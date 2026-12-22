/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-25613826'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "version.json",
    "revision": "b985fa59d1bb7944075a948fdcc9d8bc"
  }, {
    "url": "registerSW.js",
    "revision": "6d1a0a702dc49202c5ac70463ec469cb"
  }, {
    "url": "logo-taurinos.png",
    "revision": "d41d8cd98f00b204e9800998ecf8427e"
  }, {
    "url": "index.html",
    "revision": "4eaeb381c342f6de2d17c9c14223852a"
  }, {
    "url": "calendario-vacinacao.json",
    "revision": "bc48a56adb047bc3b3831c68586aa30b"
  }, {
    "url": "widgets/rebanho-widget.json",
    "revision": "9b2fb8f95a85e8d47775d20a19761a4b"
  }, {
    "url": "icons/icon-512.png",
    "revision": "43d1b43a60827a0a03ef596e7b751a5c"
  }, {
    "url": "icons/icon-192.png",
    "revision": "5299218b2444a92130f1f17d38e9d8a0"
  }, {
    "url": "assets/web-DYaSAbl3.js",
    "revision": null
  }, {
    "url": "assets/web-BqZ5AGxJ.js",
    "revision": null
  }, {
    "url": "assets/index-ClHOBd8t.js",
    "revision": null
  }, {
    "url": "assets/index-CIGW-MKW.css",
    "revision": null
  }, {
    "url": "icons/icon-192.png",
    "revision": "5299218b2444a92130f1f17d38e9d8a0"
  }, {
    "url": "icons/icon-512.png",
    "revision": "43d1b43a60827a0a03ef596e7b751a5c"
  }, {
    "url": "widgets/rebanho-widget.json",
    "revision": "9b2fb8f95a85e8d47775d20a19761a4b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "117b664663a2bee658b0711098fe2abd"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/(server\.arcgisonline\.com|mt1\.google\.com|tile\.openstreetmap\.org)\/.*/i, new workbox.CacheFirst({
    "cacheName": "taurinos-satelite-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 500,
      maxAgeSeconds: 2592000
    })]
  }), 'GET');

}));
