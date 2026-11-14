# Zenith Shield for Chrome

1. Download and unzip the Chrome extension from **Distraction Shield** in Zenith.
2. Open `chrome://extensions` in Google Chrome 120 or later and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted folder with `manifest.json`. The extracted Mac download also contains the manifest at its top level. Remove the older Zenith Shield entry before loading the new version. Reload the Zenith tab after installation.
4. Start a focus session with **Distraction Shield** enabled. The room and extension popup show when website protection is active.

Chrome installs and checks session network rules for restricted destinations. Already-open distractions are replaced with a blocked page when protection starts or the policy changes. New requests to restricted destinations are blocked and Chrome brings the focus tab forward on a blocked navigation. Rules clear when the session ends, you leave the room, the timer expires, or Chrome closes. If you install mid-session, open the extension popup and select **Reconnect current focus room**.

For native Windows app blocking, use the Windows helper from the Shield page. For native macOS app blocking, use the Mac download on Zenith's **Distraction Shield** page and run the one-time setup in **Mac App Setup** in Finder. Chrome starts the helper during protected sessions.
