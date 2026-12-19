// Le lien « Espace Clinique » du site (#gestion) ouvre désormais l'interface unique sécurisée.
(function () {
  function check() {
    if (window.location.hash === '#gestion') window.location.replace('/admin');
  }
  check();
  window.addEventListener('hashchange', check);
})();
