/* Soft dissolve for every pop-up on the site.
   Dialogs fade in (with a barely-there scale) and fade out again however they close:
   close(), the X, a backdrop click or Escape. The phone menu slides back out the way it came.
   People who ask their system for less motion get instant open/close. */
(function () {
  if (window.__mfx) return; window.__mfx = 1;
  var calm = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches };
  var css =
    'dialog[open]:not(.mnav){animation:mfxIn .38s cubic-bezier(.2,.7,.2,1)}' +
    'dialog[open]::backdrop{animation:mfxFade .38s ease}' +
    'dialog.mfx-out:not(.mnav),dialog.out:not(.mnav){animation:mfxOut .24s cubic-bezier(.4,0,.2,1) forwards}' +
    'dialog.mfx-out::backdrop,dialog.out::backdrop{animation:mfxFadeOut .24s ease forwards}' +
    'dialog.mnav.mfx-out{animation:mfxSlide .28s cubic-bezier(.4,0,.2,1) forwards}' +
    '@keyframes mfxIn{from{opacity:0;transform:scale(.985)}}' +
    '@keyframes mfxOut{to{opacity:0;transform:scale(.985)}}' +
    '@keyframes mfxFade{from{opacity:0}}' +
    '@keyframes mfxFadeOut{to{opacity:0}}' +
    '@keyframes mfxSlide{to{transform:translateX(-100%)}}' +
    '@media(prefers-reduced-motion:reduce){dialog[open],dialog[open]::backdrop,dialog.mfx-out,dialog.mfx-out::backdrop,dialog.out,dialog.out::backdrop{animation:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var P = window.HTMLDialogElement && HTMLDialogElement.prototype; if (!P) return;
  var close = P.close, show = P.showModal;
  P.close = function (v) {
    var d = this; if (!d.open || d._mfx) return;
    if (calm()) { close.call(d, v); return }
    d.classList.add('mfx-out');
    d._mfx = setTimeout(function () { d._mfx = 0; d.classList.remove('mfx-out'); close.call(d, v) }, d.classList.contains('mnav') ? 280 : 240);
  };
  P.showModal = function () {
    var d = this;
    if (d._mfx) { clearTimeout(d._mfx); d._mfx = 0; d.classList.remove('mfx-out') }
    if (!d.open) show.call(d);
  };
  // Escape: run the same fade instead of the browser's instant close.
  document.addEventListener('cancel', function (e) {
    var d = e.target;
    if (window.HTMLDialogElement && d instanceof HTMLDialogElement && !calm()) { e.preventDefault(); d.close() }
  }, true);
})();
