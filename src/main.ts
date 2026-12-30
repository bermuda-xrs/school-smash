import "leaflet/dist/leaflet.css";
import "./style.css";
import { mountApp } from "./app";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("앱을 붙일 화면이 없어요");
mountApp(root);
