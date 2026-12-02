/* 暫時的分頁（製作中） */
(function (root) {
  'use strict';
  var W = root.BGWorkshop, U = root.BGUI;
  W.tabs['cards'] = { mount: function (el) { el.innerHTML = U.state({ kind: 'building', title: '製作中', text: '' }); } };
})(window);
