import { copyFile, mkdir } from "node:fs/promises";

await import("../frontend/build.js");
const assets = ["index.html", "app.js", "style.css", "register-pwa.js", "sw.js",
  "body-reminders-sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
await mkdir(new URL("../../public/", import.meta.url), { recursive: true });
await Promise.all(assets.map(file => copyFile(
  new URL("../frontend/" + file, import.meta.url), new URL("../../public/" + file, import.meta.url)
)));
