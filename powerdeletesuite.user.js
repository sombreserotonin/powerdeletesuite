// ==UserScript==
// @name         Power Delete Suite
// @namespace    pds
// @version      2.1.0
// @description  Adds a Power Delete Suite button to Reddit profile pages in the old layout.
// @match        https://old.reddit.com/user/*
// @match        https://www.reddit.com/user/*
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  var header = document.getElementById("header-bottom-right");
  if (!header) return;
  var separator = document.createElement("span");
  separator.className = "separator";
  separator.textContent = "|";
  var link = document.createElement("a");
  link.id = "pd-delete";
  link.href = "#";
  link.textContent = "PDS";
  link.addEventListener("click", function (e) {
    e.preventDefault();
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
        alert(
          "Couldn't download Power Delete Suite from GitHub: " + err.message,
        );
      });
  });
  header.append(separator, link);
})();
