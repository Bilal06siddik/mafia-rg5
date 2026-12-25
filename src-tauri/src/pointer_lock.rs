//! Looking around with the mouse needs the Pointer Lock API. The web view of macOS has it, but refuses every request unless the
//! app's delegate answers one extra (private) question, which Tauri's web view library does not do yet:
//! https://github.com/tauri-apps/wry/issues/445. This adds the answer "yes". When the method already exists, nothing changes.

use block2::Block;
use objc2::ffi::class_addMethod;
use objc2::runtime::{AnyClass, AnyObject, Bool, Imp, Sel};
use objc2::{msg_send, sel};

unsafe extern "C-unwind" fn answer(_: *mut AnyObject, _: Sel, _: *mut AnyObject, reply: *const Block<dyn Fn(Bool)>) {
    if let Some(reply) = unsafe { reply.as_ref() } {
        reply.call((Bool::YES,));
    }
}

/// `webview` must be a live WKWebView, on the main thread.
pub unsafe fn allow(webview: *mut AnyObject) {
    type Answer = unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, *const Block<dyn Fn(Bool)>);
    unsafe {
        let delegate: *mut AnyObject = msg_send![webview, UIDelegate];
        let Some(class) = delegate.as_ref().map(|d| d.class()) else { return };
        let imp = std::mem::transmute::<Answer, Imp>(answer);
        // v@:@@? = returns nothing; self, selector, web view, block
        let added = class_addMethod(class as *const AnyClass as *mut AnyClass, sel!(_webViewDidRequestPointerLock:completionHandler:), imp, c"v@:@@?".as_ptr());
        if cfg!(feature = "check") {
            println!("mouse lock hook: class {}, added: {}", class.name().to_string_lossy(), added.as_bool());
        }
        // The web view looks up what its delegate can do only when the delegate is set.
        let none: *mut AnyObject = std::ptr::null_mut();
        let _: () = msg_send![webview, setUIDelegate: none];
        let _: () = msg_send![webview, setUIDelegate: delegate];
    }
}
