import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { project } from "./lib/project";
import { webApp } from "./lib/telegram";

// Without signed launch data every call would be refused. In dev the app can
// still be looked at in a plain browser.
if (webApp?.initData || import.meta.env.DEV) {
    const target = document.getElementById("app");
    if (!target) throw new Error("index.html has no #app to mount into");
    mount(App, { target });
} else {
    location.replace(project.repo);
}
