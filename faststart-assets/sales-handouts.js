/* Load only after an explicit click; keep all legacy navigation intact. */
(function () {
  'use strict';
  window.fsLoadTrainingVideo = function (button) {
    var frame = button.closest('.fs-training-library .fs-training-frame');
    if (!frame || frame.querySelector('iframe')) return;
    var player = document.createElement('iframe');
    player.src = 'https://www.youtube-nocookie.com/embed/WiuIHvF1EB0?rel=0';
    player.title = 'Chris Voss: 4 Questions That Will Stop Them From Ghosting You';
    player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.allowFullscreen = true;
    player.tabIndex = 0;
    frame._fsTrainingPoster = button;
    frame.replaceChildren(player);
    player.focus();
  };
  function stopHiddenPlayers() {
    document.querySelectorAll('.fs-training-library .fs-training-frame iframe').forEach(function (player) {
      var frame = player.parentElement;
      var tab = frame.closest('.tab-panel');
      var panel = frame.closest('.sub-panel');
      if ((tab && !tab.classList.contains('active')) || (panel && !panel.classList.contains('active'))) {
        if (frame._fsTrainingPoster) frame.replaceChildren(frame._fsTrainingPoster);
      }
    });
  }
  var observer = new MutationObserver(stopHiddenPlayers);
  ['tab-week1', 'w1-scripts', 'tab-calc'].forEach(function (id) {
    var panel = document.getElementById(id);
    if (panel) observer.observe(panel, { attributes: true, attributeFilter: ['class'] });
  });
})();
