# Install Zenith Shield on Mac

1. Extract the ZIP. Open `chrome://extensions` in Google Chrome, turn on **Developer mode**, then use **Load unpacked** on the extracted folder itself. It contains `manifest.json`. If upgrading, remove the old Zenith Shield entry first. Chrome should show Zenith Shield 10.7.0. Reload the Zenith tab.
2. To enable desktop app blocking, open the **Mac App Setup** subfolder in Finder and double-click **Install Zenith Mac Shield.command**. Node.js must be installed. You can also run `bash "Install Zenith Mac Shield.command"` in Terminal from that subfolder.
3. In Zenith, select **Distraction Shield → Check setup**. Chrome and the Mac helper report separately. If macOS asks, allow System Events under **System Settings → Privacy & Security → Automation** and grant Accessibility to the app named in the system prompt.
4. Start a room or solo focus session with Distraction Shield enabled. The room shows **Web + Mac Shield active** when both are running.

Chrome blocks listed websites. The Mac helper hides a listed foreground app and returns you to Zenith. It leaves the app's process running. Rules stop when the focus session ends. The helper makes no network requests and stores no credentials.

## If Apple shows “Not Opened”

This installer is unsigned and has not been notarized by Apple. This warning is separate from the Chrome extension. Only continue if you trust this Zenith download and have reviewed the installer.

1. Click **Done** in the warning.
2. Open **System Settings → Privacy & Security** and find the Zenith installer under Security.
3. Select **Open Anyway**, confirm the filename is **Install Zenith Mac Shield.command**, then approve opening it.
4. Return to Zenith and select **Check setup**.

Apple explains this approval at https://support.apple.com/102445. Keep Gatekeeper enabled. Signing and notarizing a release requires the project's Apple Developer signing identity.
