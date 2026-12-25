//! The microphone for voice chat. The game itself has a button for it, so a second question from the web view only gets missed.

/// Lets the game's own page use the microphone without WebView2's popup, and undoes a "Block" pressed there earlier: nothing else in
/// the app could. The switches in Windows Settings still apply. A Mac asks once by itself, and that question has to stay.
#[cfg(windows)]
pub fn allow(controller: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller) -> windows_core::Result<()> {
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, SetPermissionStateCompletedHandler};
    use windows_core::{Interface, w};
    unsafe {
        let profile = controller.CoreWebView2()?.cast::<ICoreWebView2_13>()?.Profile()?.cast::<ICoreWebView2Profile4>()?;
        let done = SetPermissionStateCompletedHandler::create(Box::new(|_| Ok(())));
        profile.SetPermissionState(COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, w!("http://tauri.localhost"), COREWEBVIEW2_PERMISSION_STATE_ALLOW, &done)
    }
}

/// Opens the page of the computer's settings where the microphone is switched on for programs.
#[tauri::command]
pub fn open_mic_settings() -> Result<(), String> {
    let (program, page) = if cfg!(windows) {
        ("explorer", "ms-settings:privacy-microphone")
    } else {
        ("open", "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")
    };
    std::process::Command::new(program).arg(page).spawn().map(|_| ()).map_err(|e| e.to_string())
}
