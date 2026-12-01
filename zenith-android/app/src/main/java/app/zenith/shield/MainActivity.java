package app.zenith.shield;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.net.VpnService;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.accessibility.AccessibilityManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private final ShieldState state = ShieldState.INSTANCE;
    private final Runnable onShieldChange = this::onShieldChange;
    private TextView status;
    private CheckBox consent;
    private CheckBox networkConsent;
    private Button start;
    private static final int VPN_CONSENT = 101;
    private boolean startNetworkAfterVerification;
    private ShieldSession pending;
    private String returnHost = ShieldSession.PRODUCTION;

    @Override
    public void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(246, 244, 237));
        LinearLayout body = new LinearLayout(this);
        int padding = Math.round(24 * getResources().getDisplayMetrics().density);
        body.setPadding(padding, padding, padding, padding);
        body.setOrientation(LinearLayout.VERTICAL);
        scroll.setFillViewport(true);
        scroll.addView(body);
        TextView title = text("Zenith Shield", 28);
        title.setAccessibilityHeading(true);
        body.addView(title);
        status = text("", 16);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        body.addView(status);
        body.addView(text("Zenith Shield uses Android Accessibility to identify the foreground app by its app ID during a verified focus session. It returns you to Home when a blocked app opens. Screen text and app activity stay off Zenith’s servers.", 16));
        consent = new CheckBox(this);
        consent.setText("I agree to use Accessibility for app blocking");
        consent.setChecked(getPreferences(MODE_PRIVATE).getBoolean("consent", false));
        body.addView(consent);
        Button setup = button(body, "Open Accessibility settings", () -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        setup.setEnabled(consent.isChecked());
        consent.setOnCheckedChangeListener((button, checked) -> {
            getPreferences(MODE_PRIVATE).edit().putBoolean("consent", checked).apply();
            setup.setEnabled(checked);
            if (!checked) state.disableAppReturn();
            renderStatus();
        });
        networkConsent = new CheckBox(this);
        networkConsent.setText("Disconnect listed apps from the internet for this session");
        body.addView(text("Network blocking uses a local Android VPN for listed apps. It discards those apps’ traffic on this phone and may replace another active VPN.", 16));
        body.addView(networkConsent);
        start = button(body, "Protect this focus session", this::protect);
        networkConsent.setOnCheckedChangeListener((button, checked) -> renderStatus());
        button(body, "Stop Android protection", () -> {
            pending = null;
            startNetworkAfterVerification = false;
            state.stop("Android protection is off.");
        });
        button(body, "Open Zenith", () -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://" + returnHost + "/rooms")));
            } catch (ActivityNotFoundException ignored) {
                status.setText("Open your focus room in a browser.");
            }
        });
        setContentView(scroll);
        accept(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        accept(intent);
    }

    private void accept(Intent intent) {
        Uri uri = intent.getData();
        intent.setData(null);
        if (uri != null && "zenithshield".equals(uri.getScheme()) && "session".equals(uri.getHost())) {
            pending = ShieldSession.parse(uri.getQueryParameter("host"), uri.getQueryParameter("id"),
                uri.getQueryParameter("token"), uri.getQueryParameter("expiresAt"),
                System.currentTimeMillis(), SystemClock.elapsedRealtime());
            if (pending != null) returnHost = pending.host;
        }
        renderStatus();
    }

    @Override
    protected void onStart() {
        super.onStart();
        state.addListener(onShieldChange);
    }

    @Override
    protected void onResume() {
        super.onResume();
        renderStatus();
    }

    @Override
    protected void onStop() {
        state.removeListener(onShieldChange);
        super.onStop();
    }

    private void protect() {
        if (pending == null || SystemClock.elapsedRealtime() >= pending.deadline) return;
        if (!networkConsent.isChecked()) {
            if (serviceEnabled() && consent.isChecked()) begin(false);
            return;
        }
        Intent permission = VpnService.prepare(this);
        if (permission == null) begin(true);
        else startActivityForResult(permission, VPN_CONSENT);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == VPN_CONSENT && resultCode == RESULT_OK) begin(true);
    }

    private void begin(boolean withVpn) {
        if (pending == null || SystemClock.elapsedRealtime() >= pending.deadline) return;
        startNetworkAfterVerification = withVpn;
        state.start(pending, serviceEnabled() && consent.isChecked());
        pending = null;
        renderStatus();
    }

    private void onShieldChange() {
        if (startNetworkAfterVerification && state.hasPolicy()) {
            startNetworkAfterVerification = false;
            try {
                startForegroundService(new Intent(this, ShieldVpnService.class));
            } catch (RuntimeException failure) {
                state.setNetworkStatus("Android could not start network blocking.");
            }
        }
        renderStatus();
    }

    private boolean serviceEnabled() {
        AccessibilityManager manager = getSystemService(AccessibilityManager.class);
        ComponentName component = new ComponentName(this, ShieldService.class);
        for (AccessibilityServiceInfo info : manager.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
            if (component.equals(ComponentName.unflattenFromString(info.getId()))) return true;
        }
        return false;
    }

    private void renderStatus() {
        boolean enabled = serviceEnabled();
        boolean valid = pending != null && SystemClock.elapsedRealtime() < pending.deadline;
        start.setEnabled(valid && ((enabled && consent.isChecked()) || networkConsent.isChecked()));
        if (!enabled && valid && !networkConsent.isChecked()) {
            status.setText("Accessibility is off. Enable Zenith Shield in Android settings to block apps.");
        } else if (valid) {
            status.setText("Focus session received. Tap Protect this focus session.");
        } else {
            status.setText(state.status());
        }
    }

    private TextView text(String value, int size) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(Color.rgb(20, 37, 32));
        view.setPadding(0, 12, 0, 18);
        return view;
    }

    private Button button(LinearLayout body, String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setOnClickListener(view -> action.run());
        body.addView(button);
        return button;
    }
}
