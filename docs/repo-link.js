/* On GitHub Pages (user.github.io/repo/) point the "Source on GitHub" links at github.com/user/repo. Hidden elsewhere. */
(function () {
  var m = location.hostname.match(/^([^.]+)\.github\.io$/), repo = location.pathname.split("/")[1];
  document.querySelectorAll("a[data-repo]").forEach(function (a) {
    if (m && repo) { a.href = "https://github.com/" + m[1] + "/" + repo; } else { a.hidden = true; }
  });
})();
