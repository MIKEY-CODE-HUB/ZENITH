package app.zenith.shield;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.VpnService;
import android.os.ParcelFileDescriptor;

import java.io.FileInputStream;
import java.io.IOException;
import java.util.HashSet;
import java.util.Set;

public final class ShieldVpnService extends VpnService {
    private static final String CHANNEL = "zenith-network";
    private static final String STOP = "app.zenith.shield.STOP_VPN";
    private final ShieldState shield = ShieldState.INSTANCE;
    private final Runnable onPolicyChange = this::applyPolicy;
    private ParcelFileDescriptor tunnel;
    private Set<String> selected;

    @Override
    public void onCreate() {
        super.onCreate();
        shield.addListener(onPolicyChange);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction()) || !shield.hasSession()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            // Android 14 requires an active VPN before it accepts the system-exempted service type.
            applyPolicy();
        } catch (RuntimeException failure) {
            shield.setNetworkStatus("Could not start Android network blocking.");
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void applyPolicy() {
        if (!shield.hasSession()) {
            closeTunnel();
            stopSelf();
            return;
        }
        Set<String> packages = shield.blockedNetworkPackages(this);
        if (packages.equals(selected)) return;
        closeTunnel();
        if (packages.isEmpty()) {
            selected = packages;
            if (shield.hasPolicy()) {
                shield.setNetworkStatus("No installed blocked apps to disconnect.");
                stopSelf();
            }
            return;
        }

        try {
            Builder builder = new Builder().setSession("Zenith Shield")
                .addAddress("10.239.28.1", 32).addRoute("0.0.0.0", 0)
                .addAddress("fd12:8ca0:be1::1", 128).addRoute("::", 0)
                .setBlocking(true);

            Set<String> installed = new HashSet<>();
            for (String name : packages) {
                try {
                    builder.addAllowedApplication(name);
                    installed.add(name);
                } catch (PackageManager.NameNotFoundException ignored) {
                    // The application can be removed while the policy is updated.
                }
            }

            // An empty VPN app list would route traffic from every app.
            if (installed.isEmpty()) {
                shield.setNetworkStatus("No installed blocked apps to disconnect.");
                stopSelf();
                return;
            }
            tunnel = builder.establish();
            if (tunnel == null) {
                showStatus("Android VPN permission is unavailable.");
                stopSelf();
                return;
            }
            selected = Set.copyOf(packages);
            String status = "Network blocked for " + installed.size() + " listed apps.";
            startForeground(14, notification(status));
            drain(tunnel);
            showStatus(status);
        } catch (RuntimeException failure) {
            closeTunnel();
            showStatus("Android could not apply the network block.");
            stopSelf();
        }
    }

    private void drain(ParcelFileDescriptor descriptor) {
        Thread reader = new Thread(() -> {
            try (FileInputStream input = new ParcelFileDescriptor.AutoCloseInputStream(descriptor)) {
                byte[] packet = new byte[32768];
                while (input.read(packet) != -1) {
                    // Discard selected apps' traffic locally. Nothing is forwarded.
                }
            } catch (IOException ignored) {
                // Closing the descriptor stops packet capture.
            } finally {
                new android.os.Handler(getMainLooper()).post(() -> {
                    if (tunnel == descriptor) {
                        tunnel = null;
                        selected = null;
                        showStatus("Android network protection disconnected.");
                        stopSelf();
                    }
                });
            }
        }, "zenith-vpn");
        reader.start();
    }

    private void showStatus(String message) {
        shield.setNetworkStatus(message);
        getSystemService(NotificationManager.class).notify(14, notification(message));
    }

    private Notification notification(String message) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Zenith network protection", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 14, new Intent(this, ShieldVpnService.class).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL).setContentTitle("Zenith Shield").setContentText(message)
            .setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Stop network block", stop).build()).build();
    }

    private void closeTunnel() {
        if (tunnel != null) {
            try { tunnel.close(); } catch (IOException ignored) { }
            tunnel = null;
        }
        selected = null;
    }

    @Override
    public void onRevoke() {
        closeTunnel();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        shield.removeListener(onPolicyChange);
        closeTunnel();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
