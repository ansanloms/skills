// 送信ボタンのハンドラ。入力が空なら何もせず、空でなければ履歴へ積んで入力欄を空にする。
var history = [];
document.getElementById("submit").addEventListener("click", function (ev) {
  ev.preventDefault();
  var input = document.querySelector("input[name=q]");
  var value = input.value.trim();
  if (value === "") {
    return;
  }
  history.unshift(value);
  if (history.length > 5) {
    history.pop();
  }
  input.value = "";
});
