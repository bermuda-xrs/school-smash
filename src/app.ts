import type { Map as LeafletMap, Marker as LeafletMarker } from "leaflet";
import { FEATURED_SCHOOL } from "./data/featured";
import { searchListedSchools, type ListedSchool } from "./data/schools";
import { GameAudio } from "./game/audio";
import type { GameHud, SmashGame, Weapon } from "./game/Game";
import { validNickname } from "./game/rules";
import { WEAPONS } from "./game/weapons";
import { clearSession, currentNick, hasAccount, loginAccount, registerAccount, validPin } from "./rank/account";
import { loadRanks, saveRank } from "./rank/store";
import type { SchoolPick } from "./types";

type Screen = "start" | "nick" | "picker" | "play" | "rank" | "result";

export function mountApp(root: HTMLElement): void {
  root.innerHTML = template();
  const audio = new GameAudio();
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;

  let nick = currentNick();
  if (nick && !hasAccount(nick)) {
    clearSession();
    nick = "";
  }
  let nickTab: "new" | "login" = "new";
  let school: SchoolPick | null = null;
  let game: SmashGame | null = null;
  let map: LeafletMap | null = null;
  let marker: LeafletMarker | null = null;
  let leaflet: typeof import("leaflet") | null = null;
  let mapReady: Promise<void> | null = null;
  let lastHud: GameHud | null = null;
  let weapon: Weapon = "ball";

  const show = (name: Screen) => {
    root.querySelectorAll(".screen").forEach((el) => el.classList.toggle("on", el.id === name));
    if (name === "picker") void ensureMap();
    if (name === "rank") renderRanks();
  };

  const toast = (msg: string) => {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("on");
    window.setTimeout(() => el.classList.remove("on"), 1600);
  };

  $("btnStart").onclick = () => {
    audio.unlock();
    audio.ui();
    if (nick) show("picker");
    else show("nick");
  };
  $("btnRank").onclick = () => show("rank");
  $("rankBack").onclick = () => show("start");
  $("rankOut").onclick = () => {
    clearSession();
    nick = "";
    show("nick");
  };
  $("nickBack").onclick = () => show("start");
  $("nickNew").onclick = () => setNickTab("new");
  $("nickLogin").onclick = () => setNickTab("login");
  $("nickSave").onclick = () => void saveNick();
  $("nickOut").onclick = () => {
    clearSession();
    nick = "";
    show("nick");
  };
  $("pickBack").onclick = () => show(nick ? "nick" : "start");
  $("featuredBtn").onclick = () => void chooseSchool(FEATURED_SCHOOL);
  $("searchBtn").onclick = () => void runSearch();
  $("listBtn").onclick = () => renderListedSchools($<HTMLInputElement>("schoolQ").value);
  $<HTMLInputElement>("schoolQ").addEventListener("keydown", (e) => {
    if (e.key === "Enter") void runSearch();
  });
  $("playSchool").onclick = () => {
    if (school) void startPlay(school);
  };

  $("muteBtn").onclick = () => {
    const muted = audio.toggle();
    $("muteBtn").textContent = muted ? "소리 켜기" : "소리 끄기";
  };
  $("quitBtn").onclick = () => finishRun(false);
  $("saveBtn").onclick = () => finishRun(true);
  $("detBtn").onclick = () => {
    if (!game) return;
    if (!game.detonate()) toast(game.hud().charges ? "기폭 대기 중이에요" : "먼저 다이너마이트를 붙여 주세요");
  };
  root.querySelectorAll<HTMLButtonElement>("[data-weapon]").forEach((btn) => {
    btn.onclick = () => {
      weapon = btn.dataset.weapon as Weapon;
      game?.setWeapon(weapon);
      syncWeapons();
    };
  });
  $("resultAgain").onclick = () => {
    if (school) void startPlay(school);
  };
  $("resultHome").onclick = () => {
    stopGame();
    show("start");
  };
  $("resultRank").onclick = () => show("rank");

  function setNickTab(tab: "new" | "login") {
    nickTab = tab;
    $("nickNew").classList.toggle("on", tab === "new");
    $("nickLogin").classList.toggle("on", tab === "login");
    $("nickSave").textContent = tab === "new" ? "만들기" : "들어가기";
    $("nickNote").textContent =
      tab === "new"
        ? "다른 사람이 쓰는 닉네임은 쓸 수 없어요. 비밀번호는 다음에 들어올 때 써요."
        : "만들 때 정한 닉네임과 비밀번호를 적어 주세요.";
  }

  async function saveNick() {
    const value = $<HTMLInputElement>("nickIn").value;
    const pin = $<HTMLInputElement>("pinIn").value;
    if (!validNickname(value)) {
      toast("닉네임은 2~10자로 적어 주세요");
      return;
    }
    if (!validPin(pin)) {
      toast("비밀번호는 숫자 4자리예요");
      return;
    }
    try {
      nick = nickTab === "new" ? await registerAccount(value, pin) : await loginAccount(value, pin);
      show("picker");
    } catch (err) {
      toast(err instanceof Error ? err.message : "들어가지 못했어요");
    }
  }

  function renderListedSchools(query: string) {
    const list = $("searchResults");
    const rows = searchListedSchools(query);
    list.innerHTML = "";
    if (!rows.length) {
      list.innerHTML = `<div class="hint">찾는 학교가 없어요</div>`;
      return;
    }
    for (const row of rows) {
      const btn = document.createElement("button");
      btn.className = "school-item";
      btn.innerHTML = `${escapeHtml(row.name)}<small>${escapeHtml(row.region)}</small>`;
      btn.onclick = () => void pickListed(row);
      list.append(btn);
    }
  }

  async function pickListed(row: ListedSchool) {
    toast("학교 위치를 찾는 중이에요");
    try {
      const { searchSchools } = await import("./osm/fetchCampus");
      const found = await searchSchools(`${row.name} ${row.region}`);
      const match = found.find((s) => s.name.includes(row.name.replace(/고등학교$/, ""))) ?? found[0];
      if (match) {
        void chooseSchool({ ...match, name: row.name, region: row.region });
        return;
      }
    } catch {
      // fall through to the featured snapshot only for the demo school
    }
    if (row.name === FEATURED_SCHOOL.name) void chooseSchool(FEATURED_SCHOOL);
    else toast("이 학교 위치를 찾지 못했어요. 지도에서 골라 주세요");
  }

  function syncWeapons() {
    root.querySelectorAll<HTMLButtonElement>("[data-weapon]").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.weapon === weapon);
    });
  }

  async function loadLeaflet() {
    if (leaflet) return leaflet;
    const [mod] = await Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]);
    leaflet = mod;
    return mod;
  }

  async function ensureMap() {
    if (map) {
      map.invalidateSize();
      return;
    }
    if (!mapReady) {
      mapReady = (async () => {
        const L = await loadLeaflet();
        const nextMap = L.map("map", { zoomControl: false }).setView([36.4, 127.9], 7);
        map = nextMap;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자',
        }).addTo(nextMap);
        nextMap.on("click", (e) => {
          void pickNear(e.latlng.lat, e.latlng.lng);
        });
        paintSchool(school ?? FEATURED_SCHOOL);
        window.setTimeout(() => nextMap.invalidateSize(), 50);
      })();
    }
    await mapReady;
    const readyMap = map as LeafletMap | null;
    readyMap?.invalidateSize();
  }

  function paintSchool(next: SchoolPick) {
    school = next;
    $("pickedName").textContent = next.name;
    $("pickedRegion").textContent = next.region || "선택한 학교";
    $("playSchool").toggleAttribute("disabled", false);
    const readyMap = map as LeafletMap | null;
    if (!readyMap || !leaflet) return;
    const L = leaflet;
    readyMap.setView([next.lat, next.lon], 16);
    if (marker) marker.remove();
    marker = L.marker([next.lat, next.lon], {
      icon: L.divIcon({
        className: "school-pin",
        html: "<span></span>",
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      }),
    })
      .addTo(readyMap)
      .bindPopup(next.name)
      .openPopup();
  }

  async function chooseSchool(next: SchoolPick) {
    paintSchool(next);
    if (!map) await ensureMap();
    paintSchool(next);
  }

  async function runSearch() {
    const q = $<HTMLInputElement>("schoolQ").value.trim();
    const list = $("searchResults");
    if (!q) {
      list.innerHTML = "";
      return;
    }
    if (q.includes("민족") || q.includes("사관")) {
      void chooseSchool(FEATURED_SCHOOL);
    }
    list.innerHTML = `<div class="hint">찾는 중이에요</div>`;
    try {
      const { searchSchools } = await import("./osm/fetchCampus");
      const found = await searchSchools(q);
      const rows = q.includes("민족사관")
        ? [FEATURED_SCHOOL, ...found.filter((s) => !/민족사관|Minjok Leadership/i.test(s.name))]
        : found;
      if (!rows.length) {
        list.innerHTML = `<div class="hint">검색 결과가 없어요. 지도에서 학교를 눌러 보세요.</div>`;
        return;
      }
      list.innerHTML = "";
      for (const row of rows) {
        const btn = document.createElement("button");
        btn.className = "school-item";
        btn.innerHTML = `${escapeHtml(row.name)}<small>${escapeHtml(row.region)}</small>`;
        btn.onclick = () => void chooseSchool(row);
        list.append(btn);
      }
      void chooseSchool(rows[0]);
    } catch {
      list.innerHTML = `<div class="hint">검색이 잠시 안 돼요. 민족사관고등학교는 바로 고를 수 있어요.</div>`;
    }
  }

  async function pickNear(lat: number, lon: number) {
    try {
      const url =
        "https://nominatim.openstreetmap.org/reverse?" +
        new URLSearchParams({ lat: String(lat), lon: String(lon), format: "json", zoom: "18" });
      const res = await fetch(url);
      const row = (await res.json()) as { name?: string; display_name?: string; lat: string; lon: string; boundingbox?: string[]; osm_type?: string; osm_id?: number };
      const name = row.name || row.display_name?.split(",")[0] || "이 위치";
      void chooseSchool({
        id: `${row.osm_type ?? "pin"}-${row.osm_id ?? `${lat},${lon}`}`,
        name,
        region: row.display_name ?? "",
        lat,
        lon,
        bbox: row.boundingbox
          ? [Number(row.boundingbox[0]), Number(row.boundingbox[2]), Number(row.boundingbox[1]), Number(row.boundingbox[3])]
          : [lat - 0.002, lon - 0.002, lat + 0.002, lon + 0.002],
      });
    } catch {
      void chooseSchool({
        id: `pin-${lat.toFixed(5)},${lon.toFixed(5)}`,
        name: "지도에서 고른 곳",
        region: "주변 건물로 학교를 지어요",
        lat,
        lon,
        bbox: [lat - 0.002, lon - 0.002, lat + 0.002, lon + 0.002],
      });
    }
  }

  async function startPlay(next: SchoolPick) {
    school = next;
    $("loading").classList.add("on");
    $("loading").textContent = "학교를 짓는 중이에요";
    show("play");
    stopGame();
    try {
      const [{ loadCampus }, { generateCampus }, { SmashGame }] = await Promise.all([
        import("./osm/fetchCampus"),
        import("./gen/campus"),
        import("./game/Game"),
      ]);
      const campusData = await loadCampus(next);
      const campus = generateCampus(campusData);
      if (!campus.voxels.length) throw new Error("empty");
      $("schoolNow").textContent = next.name;
      $("sourceNote").textContent =
        campus.source === "generated-fallback"
          ? "지도에 건물이 없어 같은 생성기로 캠퍼스를 지었어요"
          : "OpenStreetMap 건물 윤곽으로 지었어요";
      const canvas = $<HTMLCanvasElement>("game");
      weapon = "ball";
      syncWeapons();
      game = new SmashGame(canvas, campus, audio, renderHud);
      game.start();
      $("saveBtn").toggleAttribute("disabled", true);
    } catch (err) {
      console.error(err);
      toast("학교를 불러오지 못했어요");
      show("picker");
    } finally {
      $("loading").classList.remove("on");
    }
  }

  function renderHud(hud: GameHud) {
    lastHud = hud;
    $("scoreN").textContent = hud.score.toLocaleString("ko-KR");
    $("pctN").textContent = `${hud.destruction}%`;
    ($("bar") as HTMLElement).style.width = `${hud.destruction}%`;
    $("combo").hidden = hud.combo < 2;
    $("comboN").textContent = String(hud.combo);
    $("feverBanner").classList.toggle("on", hud.fever);
    $("feverLeft").textContent = hud.fever ? `${hud.feverLeft.toFixed(1)}초` : "";
    document.body.classList.toggle("fever", hud.fever);
    $("saveBtn").toggleAttribute("disabled", hud.score <= 0);
    const det = $<HTMLButtonElement>("detBtn");
    det.disabled = hud.charges <= 0;
    det.textContent = `기폭 ${hud.charges}개`;
    const selected = root.querySelector<HTMLButtonElement>(`[data-weapon="${hud.weapon}"]`);
    if (selected) selected.classList.toggle("cool", hud.cooldown > 0);
  }

  function finishRun(save: boolean) {
    if (!game || !school) {
      stopGame();
      show("picker");
      return;
    }
    const hud = lastHud ?? game.hud();
    if (save && hud.score > 0) {
      saveRank({
        nick: nick || "이름없음",
        school: school.name,
        score: hud.score,
        destruction: hud.destruction,
        at: Date.now(),
      });
    }
    $("resultTitle").textContent = save ? "기록을 저장했어요" : "저장하지 않고 나왔어요";
    $("resultScore").textContent = hud.score.toLocaleString("ko-KR");
    $("resultPct").textContent = `${hud.destruction}%`;
    $("resultSchool").textContent = school.name;
    stopGame();
    show("result");
  }

  function stopGame() {
    game?.dispose();
    game = null;
    document.body.classList.remove("fever");
  }

  function renderRanks() {
    const rows = loadRanks();
    const list = $("rankList");
    if (!rows.length) {
      list.innerHTML = `<p class="hint">아직 기록이 없어요. 한 판 부수고 저장하고 끝내기를 눌러 주세요.</p>`;
      return;
    }
    list.innerHTML = rows
      .map(
        (r, i) =>
          `<div class="rank-row"><b>${i + 1}</b><span>${escapeHtml(r.nick)} · ${escapeHtml(r.school)}</span><strong>${r.score.toLocaleString("ko-KR")}</strong></div>`,
      )
      .join("");
  }

    setNickTab("new");
    renderListedSchools("");
    show("start");
    drawPixelSchool($<HTMLCanvasElement>("pixelSchool"));
  }

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

function drawPixelSchool(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const px = 6;
  canvas.width = 46 * px;
  canvas.height = 24 * px;
  ctx.imageSmoothingEnabled = false;
  const p = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x * px, y * px, w * px, h * px);
  };
  p(0, 0, 46, 24, "#12162b");
  p(6, 10, 28, 12, "#d9c7a2");
  p(6, 8, 28, 2, "#8a4b3a");
  p(18, 4, 4, 4, "#c5d0dc");
  p(19, 2, 2, 2, "#f0c14a");
  for (let y = 12; y <= 18; y += 3) {
    for (let x = 8; x <= 30; x += 4) p(x, y, 2, 2, "#f0c14a");
  }
  p(18, 18, 4, 4, "#3b2a22");
  p(36, 6, 3, 3, "#f0c14a");
  p(38, 8, 2, 2, "#ffdf7a");
  p(34, 9, 2, 2, "#fff4c2");
}

function template(): string {
  return `
  <section class="screen" id="start">
    <canvas class="pixel-school" id="pixelSchool" aria-hidden="true"></canvas>
    <h1 class="brand">학교 <span>부수기</span></h1>
    <p class="tag">쌓인 스트레스, 한 방에. 실제 지도 위 학교를 부숴 보세요.</p>
    <div class="stack">
      <button class="btn pri" id="btnStart">게임 시작</button>
      <button class="btn" id="btnRank">랭킹</button>
    </div>
    <p class="fine">학교와 관계없는 비공식 패러디 게임이에요. 지도 © OpenStreetMap 기여자</p>
  </section>

  <section class="screen" id="nick">
    <div class="panel">
      <h2>닉네임 정하기</h2>
      <div class="nick-tabs">
        <button class="btn on" id="nickNew">처음이에요</button>
        <button class="btn" id="nickLogin">이미 있어요</button>
      </div>
      <p class="hint" id="nickNote">다른 사람이 쓰는 닉네임은 쓸 수 없어요. 비밀번호는 다음에 들어올 때 써요.</p>
      <input class="field" id="nickIn" maxlength="10" placeholder="2~10자" autocomplete="off" />
      <input class="field" id="pinIn" type="password" inputmode="numeric" maxlength="4" placeholder="숫자 4자리" autocomplete="off" />
      <div class="stack">
        <button class="btn pri" id="nickSave">만들기</button>
        <button class="btn ghost" id="nickBack">뒤로</button>
      </div>
      <button class="btn ghost" id="nickOut">로그아웃</button>
    </div>
  </section>

  <section class="screen" id="picker">
    <div id="map"></div>
    <div class="picker-top">
      <div class="picker-card">
        <button class="btn ghost" id="pickBack">뒤로</button>
        <input class="field" id="schoolQ" placeholder="학교 이름 찾기" />
        <button class="btn pri" id="searchBtn">지도 찾기</button>
        <button class="btn" id="listBtn">목록</button>
      </div>
      <div class="featured">
        <div><b>추천</b> 민족사관고등학교<br /><small>강원 횡성군 · v1 데모</small></div>
        <button class="btn pri" id="featuredBtn">바로 고르기</button>
      </div>
      <div class="result-list" id="searchResults"></div>
    </div>
    <div class="picker-bottom">
      <div class="featured">
        <div><b id="pickedName">민족사관고등학교</b><br /><small id="pickedRegion">강원 횡성군 안흥면</small></div>
        <button class="btn pri" id="playSchool">이 학교 부수기</button>
      </div>
      <div class="map-attrib">© OpenStreetMap 기여자</div>
    </div>
  </section>

  <section class="screen" id="play">
    <canvas id="game"></canvas>
    <div class="hud">
      <div class="scorecard">
        <div class="label" id="schoolNow">학교</div>
        <div class="label">점수</div>
        <strong id="scoreN">0</strong>
        <div class="gauge"><i id="bar"></i></div>
        <div>파괴 <strong id="pctN">0%</strong></div>
        <div class="label" id="sourceNote"></div>
      </div>
      <div class="play-actions">
        <button class="btn" id="muteBtn">소리 끄기</button>
        <button class="btn pri" id="saveBtn" disabled>저장하고 끝내기</button>
        <button class="btn ghost" id="quitBtn">나가기</button>
      </div>
    </div>
    <div class="combo" id="combo" hidden>콤보 <b id="comboN">2</b></div>
    <div class="fever-banner" id="feverBanner"><b>피버 타임!</b> 대기 시간 없이, 점수 2배 <span id="feverLeft"></span></div>
    <div class="dock">
      <div class="weapons">
        ${WEAPONS.map((w, i) => `<button class="wp${i === 0 ? " on" : ""}" data-weapon="${w.id}">${w.name}</button>`).join("")}
      </div>
      <button class="det" id="detBtn">기폭 0개</button>
    </div>
    <div class="play-attrib">© OpenStreetMap</div>
    <div class="toast" id="toast"></div>
  </section>

  <section class="screen" id="result">
    <div class="panel">
      <h2 id="resultTitle">기록</h2>
      <p class="hint" id="resultSchool"></p>
      <p>점수 <b id="resultScore">0</b></p>
      <p>파괴 <b id="resultPct">0%</b></p>
      <div class="stack">
        <button class="btn pri" id="resultAgain">한 판 더</button>
        <button class="btn" id="resultRank">랭킹</button>
        <button class="btn ghost" id="resultHome">처음으로</button>
      </div>
    </div>
  </section>

  <section class="screen" id="rank">
    <div class="panel">
      <h2>랭킹</h2>
      <p class="hint">이 기기에만 저장되는 기록이에요.</p>
      <div class="rank-list" id="rankList"></div>
      <button class="btn pri" id="rankBack">뒤로</button>
      <button class="btn ghost" id="rankOut">로그아웃</button>
    </div>
  </section>

  <div class="loading" id="loading">학교를 짓는 중이에요</div>
  `;
}
