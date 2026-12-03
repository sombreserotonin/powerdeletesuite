javascript: (function () {
  if (
    !/(^|\.)reddit\.com$/.test(location.hostname) ||
    location.pathname.indexOf("/user/") !== 0
  ) {
    if (
      confirm("Power Delete Suite runs on your Reddit profile. Go there now?")
    ) {
      location.href = "https://old.reddit.com/user/me/overview";
    }
    return;
  }
  fetch(
    "https://raw.githubusercontent.com/sombreserotonin/powerdeletesuite/master/powerdeletesuite.js?" +
      Date.now(),
  )
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    })
    .then(function (code) {
      var script = document.createElement("script");
      script.id = "pd-script";
      script.textContent = code;
      document.head.appendChild(script);
    })
    .catch(function (err) {
      alert("Couldn't download Power Delete Suite from GitHub: " + err.message);
    });
})();
