
"use strict";

// =====================================
// BusMap Itoshima
// Phase 3：バスアニメーション
// =====================================


// -------------------------------------
// 1. 基本設定
// -------------------------------------

const INITIAL_CENTER = [33.522, 130.190];
const INITIAL_ZOOM = 12;

const mapElement = document.getElementById("map");
const routeListElement = document.getElementById("routeList");
const resetButton = document.getElementById("resetMap");

if (!mapElement) {
  console.error("map が見つかりません");
}

if (typeof L === "undefined") {
  console.error("Leafletが読み込まれていません");
}


// -------------------------------------
// 2. 白糸線データ
// -------------------------------------

const routes = [
  {
    id: "shiraito",
    name: "白糸線",
    color: "#2563eb",

    stops: [
      { name: "前原駅南口", lat: 33.55661733006474, lng: 130.1992836638313 },
      { name: "南風台入口", lat: 33.550939498223705, lng: 130.1971271606821 },
      { name: "南風台中央", lat: 33.5489434076725, lng: 130.195461992872 },
      { name: "多久", lat: 33.5448246832026, lng: 130.1953942376346 },
      { name: "宮地嶽入口", lat: 33.54158201089864, lng: 130.19154316435052 },
      { name: "野添", lat: 33.53707169586137, lng: 130.18816606931676 },
      { name: "真方", lat: 33.534071865014354, lng: 130.18731720522246 },
      { name: "蛇石", lat: 33.52487851867237, lng: 130.1916897235768 },
      { name: "本区", lat: 33.52121305722921, lng: 130.1909366788102 },
      { name: "八反田", lat: 33.51280823638914, lng: 130.1943375265411 },
      { name: "瀬戸", lat: 33.5133758782694, lng: 130.18395593380146 },
      { name: "長糸支所", lat: 33.51121749363311, lng: 130.19558875937656 },
      { name: "飯原口", lat: 33.50722843846738, lng: 130.1979480930921 },
      { name: "長野（前原）", lat: 33.50220087428183, lng: 130.1980791671831 },
      { name: "別処", lat: 33.49730964844752, lng: 130.19578537059078 },
      { name: "白糸の森", lat: 33.49252745633985, lng: 130.17920449793257 },
      { name: "白糸", lat: 33.488318909011404, lng: 130.17861466452314 }
    ]
  }
];


// -------------------------------------
// 3. 時刻表データ
// -------------------------------------

// JSONから読み込んだ全便を保存
let trips = [];

// シミュレーション開始・終了時刻
let simulationStart = 0;
let simulationEnd = 0;

// シミュレーション経過時間
let elapsedMinutes = 0;

// 時刻を「0時からの分数」に変換
function timeToMinutes(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

// 分数を HH:mm に変換
function formatDemoTime(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = Math.floor(minutes % 60);

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}


// -------------------------------------
// 4. 地図初期化
// -------------------------------------

let map = null;

if (typeof L !== "undefined" && mapElement) {
  map = L.map(mapElement, {
    zoomControl: true,
    scrollWheelZoom: true
  });

  map.setView(INITIAL_CENTER, INITIAL_ZOOM);

  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }
  ).addTo(map);
}


// -------------------------------------
// 5. 路線表示
// -------------------------------------

const routeLayers = {};

function createRoute(route) {
  if (!map) return;

  const layerGroup = L.layerGroup();

  const coordinates = route.stops.map(stop => [
    stop.lat,
    stop.lng
  ]);

  // 路線
  const line = L.polyline(coordinates, {
    color: route.color,
    weight: 5,
    opacity: 0.85,
    lineCap: "round",
    lineJoin: "round"
  });

  layerGroup.addLayer(line);

  // バス停
  route.stops.forEach((stop, index) => {
    const marker = L.circleMarker(
      [stop.lat, stop.lng],
      {
        radius: 6,
        color: "#ffffff",
        weight: 2,
        fillColor: route.color,
        fillOpacity: 1
      }
    );

    marker.bindTooltip(
      `${index + 1}. ${stop.name}`
    );

    layerGroup.addLayer(marker);
  });

  routeLayers[route.id] = layerGroup;
  layerGroup.addTo(map);
}


// -------------------------------------
// 6. 路線一覧
// -------------------------------------

function createRouteList() {
  if (!routeListElement) return;

  routeListElement.innerHTML = "";

  routes.forEach(route => {
    const item = document.createElement("label");
    item.className = "route-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;

    checkbox.addEventListener("change", () => {
      const layer = routeLayers[route.id];

      if (!layer || !map) return;

      if (checkbox.checked) {
        layer.addTo(map);
      } else {
        map.removeLayer(layer);
      }
    });

    const color = document.createElement("span");
    color.className = "route-color";
    color.style.backgroundColor = route.color;

    const name = document.createElement("span");
    name.className = "route-name";
    name.textContent = route.name;

    item.append(checkbox, color, name);
    routeListElement.appendChild(item);
  });
}


// -------------------------------------
// 7. 路線全体を表示
// -------------------------------------

function fitRouteBounds() {
  if (!map) return;

  const points = [];

  routes.forEach(route => {
    route.stops.forEach(stop => {
      points.push([stop.lat, stop.lng]);
    });
  });

  if (points.length > 0) {
    map.fitBounds(points, {
      padding: [40, 40],
      maxZoom: 14
    });
  }
}


// -------------------------------------
// 8. バスアイコン
// -------------------------------------

const busIcon = L.divIcon({
  className: "bus-marker",
  html: `
    <div style="
      font-size: 30px;
      width: 38px;
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: center;
      filter: drop-shadow(0 2px 3px rgba(0,0,0,0.4));
    ">🚌</div>
  `,
  iconSize: [38, 38],
  iconAnchor: [19, 19]
});



// -------------------------------------
// 9. バス運行コントロール
// -------------------------------------

let busMarker = null;
let animationFrame = null;
let isPlaying = false;
let elapsedMinutes = 0;
let previousFrameTime = null;

// 再生速度
let playbackSpeed = 1;

// バスマーカーを準備
function ensureBusMarker() {
  if (!map || busMarker) return;

  const firstStop = routes[0].stops[0];

  busMarker = L.marker(
    [firstStop.lat, firstStop.lng],
    {
      icon: busIcon,
      zIndexOffset: 1000
    }
  ).addTo(map);

  busMarker.bindTooltip("白糸線 36系統");
}

function createBusControls() {
  const mapTop = document.querySelector(".map-top");

  if (!mapTop) return;

  const panel = document.createElement("div");
  panel.id = "busDemoControls";

  panel.style.cssText = `
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
    padding: 14px;
    background: #f1f5f9;
    border-radius: 12px;
  `;

  panel.innerHTML = `
    <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
      <strong>運行シミュレーター</strong>
      <span id="busTimeLabel" style="font-size:22px; font-weight:bold;">
        08:37
      </span>
    </div>

    <input
      id="busTimeSlider"
      type="range"
      min="0"
      max="28"
      step="0.1"
      value="0"
      style="width:100%; cursor:pointer;"
    >

    <div style="width:100%; display:flex; justify-content:space-between; font-size:12px; color:#64748b;">
      <span>08:37</span>
      <span>09:05</span>
    </div>

    <button id="busPlay" type="button">▶ 再生</button>
    <button id="busPause" type="button">Ⅱ 一時停止</button>
    <button id="busReset" type="button">↺ リセット</button>
    <select id="busSpeed" style="
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 9px;
  background: white;
  color: #1e293b;
  cursor: pointer;
">
  <option value="1">1倍速</option>
  <option value="5">5倍速</option>
  <option value="10">10倍速</option>
</select>

    <span id="busStatus" style="font-size:13px; color:#334155; font-weight:600;">
      試運転待機中
    </span>
  `;

  const buttonStyle = `
    border:none;
    border-radius:8px;
    padding:9px 13px;
    background:#1e293b;
    color:white;
    cursor:pointer;
    font-size:13px;
  `;

  panel.querySelectorAll("button").forEach(button => {
    button.style.cssText = buttonStyle;
  });

  mapTop.appendChild(panel);

  document.getElementById("busPlay")
    .addEventListener("click", startBus);

  document.getElementById("busPause")
    .addEventListener("click", pauseBus);

　// 再生速度の変更
　document.getElementById("busSpeed")
  .addEventListener("change", event => {
    playbackSpeed = Number(event.target.value);
  });
  
  // スライダー操作
  document.getElementById("busTimeSlider")
    .addEventListener("input", event => {
      pauseBus();

      elapsedMinutes = Number(event.target.value);

      updateBusAtElapsed();
      syncTimeSlider();

      const totalMinutes =
        timetableMinutes[timetableMinutes.length - 1] -
        timetableMinutes[0];

      updateBusStatus(
        elapsedMinutes,
        elapsedMinutes >= totalMinutes
      );
    });
}



// -------------------------------------
// 10. バスの位置を計算
// -------------------------------------

function getBusPosition(minutes) {
  const stops = routes[0].stops;

  for (let i = 0; i < timetableMinutes.length - 1; i++) {
    const startTime = timetableMinutes[i];
    const endTime = timetableMinutes[i + 1];

    if (minutes >= startTime && minutes <= endTime) {
      const progress =
        (minutes - startTime) / (endTime - startTime);

      const start = stops[i];
      const end = stops[i + 1];

      const lat =
        start.lat + (end.lat - start.lat) * progress;

      const lng =
        start.lng + (end.lng - start.lng) * progress;

      return {
        lat,
        lng,
        stopIndex: i,
        nextStopIndex: i + 1
      };
    }
  }

  return null;
}


// -------------------------------------
// 11. 時刻表示
// -------------------------------------

function formatDemoTime(minutes) {
  const total = timeToMinutes("08:37") + minutes;

  const hour = Math.floor(total / 60);
  const minute = Math.floor(total % 60);

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}


function updateBusStatus(minutes, arrived = false) {
  const status = document.getElementById("busStatus");

  if (!status) return;

  if (arrived) {
    status.textContent = "9:05 白糸に到着";
    return;
  }

  const position = getBusPosition(
    timetableMinutes[0] + minutes
  );

  if (!position) return;

  const currentTime = formatDemoTime(minutes);
  const nextStop = routes[0].stops[position.nextStopIndex];

  status.textContent =
    `${currentTime} ｜ 次の停留所：${nextStop.name}`;
}


// -------------------------------------
// スライダーとバス位置の同期
// -------------------------------------

function syncTimeSlider() {
  const slider = document.getElementById("busTimeSlider");
  const label = document.getElementById("busTimeLabel");

  if (slider) {
    slider.value = elapsedMinutes;
  }

  if (label) {
    label.textContent = formatDemoTime(elapsedMinutes);
  }
}

// 指定時刻のバス位置を反映
function updateBusAtElapsed() {
  ensureBusMarker();

  const position = getBusPosition(
    timetableMinutes[0] + elapsedMinutes
  );

  if (position && busMarker) {
    busMarker.setLatLng([
      position.lat,
      position.lng
    ]);
  }
}


// -------------------------------------
// 12. バスを動かす
// -------------------------------------

function animateBus(now) {
  if (!isPlaying) return;

  if (previousFrameTime === null) {
    previousFrameTime = now;
  }

  const deltaSeconds =
    (now - previousFrameTime) / 1000;

  previousFrameTime = now;

  elapsedMinutes += deltaSeconds * playbackSpeed;
  syncTimeSlider();

  const totalMinutes =
    timetableMinutes[timetableMinutes.length - 1] -
    timetableMinutes[0];

  if (elapsedMinutes >= totalMinutes) {
    elapsedMinutes = totalMinutes;

    const lastStop = routes[0].stops[
      routes[0].stops.length - 1
    ];

    busMarker.setLatLng([
      lastStop.lat,
      lastStop.lng
    ]);

    isPlaying = false;
    animationFrame = null;

    syncTimeSlider();
    updateBusStatus(elapsedMinutes, true);
    return;
  }

  const position = getBusPosition(
    timetableMinutes[0] + elapsedMinutes
  );

  if (position) {
    busMarker.setLatLng([
      position.lat,
      position.lng
    ]);

    updateBusStatus(elapsedMinutes);
  }

  animationFrame = requestAnimationFrame(animateBus);
}



// -------------------------------------
// 13. 再生
// -------------------------------------

function startBus() {
  if (!map || isPlaying) return;

  ensureBusMarker();

  const totalMinutes =
    timetableMinutes[timetableMinutes.length - 1] -
    timetableMinutes[0];

  if (elapsedMinutes >= totalMinutes) {
    elapsedMinutes = 0;
  }

  updateBusAtElapsed();
  syncTimeSlider();

  isPlaying = true;
  previousFrameTime = null;

  animationFrame = requestAnimationFrame(animateBus);
}


// -------------------------------------
// 14. 一時停止
// -------------------------------------

function pauseBus() {
  isPlaying = false;

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  previousFrameTime = null;

  const status = document.getElementById("busStatus");

  if (status) {
    status.textContent =
      `${formatDemoTime(elapsedMinutes)} ｜ 一時停止中`;
  }
}


// -------------------------------------
// 15. リセット
// -------------------------------------

function resetBus() {
  pauseBus();

  elapsedMinutes = 0;
  syncTimeSlider();

  const firstStop = routes[0].stops[0];

  if (busMarker) {
    busMarker.setLatLng([
      firstStop.lat,
      firstStop.lng
    ]);
  }

  const status = document.getElementById("busStatus");

  if (status) {
    status.textContent = "試運転待機中 ｜ 8:37発";
  }
}


// -------------------------------------
// 16. 初期位置に戻る
// -------------------------------------

if (resetButton) {
  resetButton.addEventListener("click", () => {
    fitRouteBounds();
  });
}


// -------------------------------------
// 17. 地図サイズ調整
// -------------------------------------

function refreshMapSize() {
  if (map) {
    map.invalidateSize({
      pan: false
    });
  }
}


// -------------------------------------
// 18. 初期化
// -------------------------------------

async function initializeApp() {
  try {
    // 時刻表JSONを読み込む
    const response = await fetch("./data/timetables.json");

    if (!response.ok) {
      throw new Error("時刻表データを読み込めません");
    }

    const data = await response.json();

    const trip = data.routes.shiraito.trips.find(
      trip => trip.id === "shiraito-down-0837"
    );

    if (!trip) {
      throw new Error("対象便が見つかりません");
    }

    timetableMinutes = trip.stopTimes.map(timeToMinutes);

    // アプリ初期化
    if (map) {
      routes.forEach(createRoute);

      createRouteList();

      createBusControls();

      requestAnimationFrame(() => {
        refreshMapSize();
        fitRouteBounds();
      });

      window.addEventListener("resize", refreshMapSize);

      console.log("BusMap Itoshima 起動");
      console.log("時刻表JSON読み込み成功");
      console.log("白糸線バス停数:", routes[0].stops.length);
    }

  } catch (error) {
    console.error("初期化エラー:", error);
  }
}

initializeApp();
