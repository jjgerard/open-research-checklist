// Mobile menu: adds a hamburger button in front of the site navigation.
// Without JavaScript the links simply stay visible, wrapped under the brand.
(function () {
  var nav = document.querySelector('.sitenav');
  if (!nav) return;
  var bar = nav.parentNode;
  nav.id = nav.id || 'sitenav';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'navtoggle';
  btn.setAttribute('aria-controls', nav.id);
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'Menu');
  btn.innerHTML = '<span class="bars" aria-hidden="true"></span>';
  bar.insertBefore(btn, nav);
  document.documentElement.classList.add('has-navtoggle');
  function set(open) {
    bar.classList.toggle('nav-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.addEventListener('click', function () { set(!bar.classList.contains('nav-open')); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a,button')) set(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && bar.classList.contains('nav-open')) { set(false); btn.focus(); }
  });
  document.addEventListener('click', function (e) { if (!bar.contains(e.target)) set(false); });
  window.addEventListener('resize', function () { if (window.innerWidth > 760) set(false); });
})();
