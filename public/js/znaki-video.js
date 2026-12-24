/* Оживающие знаки: в покое картинка, при наведении на карточку играет ролик.
   Карточка не двигается. На телефоне ролик играет, когда карточка видна на экране. */
(function () {
  var V = { aries: '/video/znaki/aries.mp4?v=2', taurus: '/video/znaki/taurus.mp4', cancer: '/video/znaki/cancer.mp4', gemini: '/video/znaki/gemini.mp4', leo: '/video/znaki/leo.mp4', libra: '/video/znaki/libra.mp4', virgo: '/video/znaki/virgo.mp4', scorpio: '/video/znaki/scorpio.mp4', sagittarius: '/video/znaki/sagittarius.mp4' };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var hover = matchMedia('(hover: hover)').matches;
  var io = !hover && 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.isIntersecting ? e.target._zp() : e.target._zs(); });
  }, { threshold: 0.6 }) : null;
  document.querySelectorAll('img').forEach(function (img) {
    var m = (img.getAttribute('src') || '').match(/\/img\/([a-z]+)\.webp$/);
    if (!m || !V[m[1]]) return;
    var box = img.parentElement;
    if (img.getBoundingClientRect().width < 100 && img.width < 100) return;
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    var cs = getComputedStyle(img);
    var v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    
    v.style.cssText = 'position:absolute;left:' + img.offsetLeft + 'px;top:' + img.offsetTop + 'px;width:' + img.offsetWidth + 'px;height:' + img.offsetHeight +
      'px;object-fit:' + cs.objectFit + ';object-position:' + cs.objectPosition + ';border-radius:' + cs.borderRadius + ';opacity:0;transition:opacity .45s;pointer-events:none';
    box.appendChild(v);
    var fit = function () { v.style.left = img.offsetLeft + 'px'; v.style.top = img.offsetTop + 'px'; v.style.width = img.offsetWidth + 'px'; v.style.height = img.offsetHeight + 'px'; };
    var t;
    var play = function () {
      clearTimeout(t); fit();
      if (!v.src) v.src = V[m[1]];
      var p = v.play(); if (p && p.catch) p.catch(function () {});
      v.onplaying = function () { v.style.opacity = '1'; };
      if (!v.paused) v.style.opacity = '1';
    };
    var stop = function () {
      v.style.opacity = '0';
      t = setTimeout(function () { v.pause(); try { v.currentTime = 0; } catch (e) {} }, 480);
    };
    var card = img.closest('a') || box;
    if (hover) { card.addEventListener('mouseenter', play); card.addEventListener('mouseleave', stop); }
    else if (io) { card._zp = play; card._zs = stop; io.observe(card); }
    addEventListener('resize', fit);
  });
})();
