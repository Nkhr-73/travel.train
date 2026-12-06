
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
// 2. 路線データ
// -------------------------------------

let routes = [];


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
 // 9. 複数バス運行コントロール
 // -------------------------------------

const busMarkers = new Map();

let animationFrame = null;
let isPlaying = false;
let previousFrameTime = null;
let playbackSpeed = 1;

// 現在のシミュレーション時刻
function getCurrentTime() {
  return simulationStart + elapsedMinutes;
}

// 方向に応じた停留所順を取得

function getTripStops(trip) {
  const route = routes.find(
    route => route.id === trip.routeId
  );

  if (!route) {
    throw new Error(`路線が見つかりません: ${trip.routeId}`);
  }

  // 白糸線の上りだけは従来どおり逆順
  if (
    trip.routeId === "shiraito" &&
    trip.direction === "上り"
  ) {
    return [...route.stops].reverse();
  }

  // 深江線はroutes.jsonに登録した順番を使用
  return route.stops;
}

function getTripRouteName(trip) {
  const route = routes.find(
    route => route.id === trip.routeId
  );

  return route ? route.name : "不明な路線";
}


// バスの位置を計算

function getTripPosition(trip, currentTime) {
  const stops = getTripStops(trip);

  const times = trip.stopTimes.map(time =>
    time === null ? null : timeToMinutes(time)
  );

  const validIndices = times
    .map((time, index) => time === null ? -1 : index)
    .filter(index => index >= 0);

  if (validIndices.length === 0) return null;

  const firstIndex = validIndices[0];
  const lastIndex = validIndices[validIndices.length - 1];

  const startTime = times[firstIndex];
  const endTime = times[lastIndex];

  if (currentTime < startTime || currentTime > endTime) {
    return null;
  }

  // 終点に到着
  if (currentTime === endTime) {
    return {
      lat: stops[lastIndex].lat,
      lng: stops[lastIndex].lng,
      arrived: true,
      currentStopIndex: lastIndex
    };
  }

  // 2地点間のおおよその距離を計算
  function distance(a, b) {
    const lat = (a.lat + b.lat) / 2 * Math.PI / 180;

    const dx = (b.lng - a.lng) * 111320 * Math.cos(lat);
    const dy = (b.lat - a.lat) * 111320;

    return Math.sqrt(dx * dx + dy * dy);
  }

  // 時刻が設定された停留所同士を探す
  for (let k = 0; k < validIndices.length - 1; k++) {
    const startIndex = validIndices[k];
    const endIndex = validIndices[k + 1];

    const t1 = times[startIndex];
    const t2 = times[endIndex];

    if (currentTime < t1 || currentTime > t2) {
      continue;
    }

    const duration = t2 - t1;

    const progress = duration === 0
      ? 1
      : (currentTime - t1) / duration;

    // 区間内の全停留所を含めた距離を計算
    const distances = [];
    let totalDistance = 0;

    for (let i = startIndex; i < endIndex; i++) {
      const d = distance(stops[i], stops[i + 1]);
      distances.push(d);
      totalDistance += d;
    }

    // 移動距離に応じた現在位置
    const targetDistance = totalDistance * progress;

    let passedDistance = 0;

    for (let i = startIndex; i < endIndex; i++) {
      const segmentDistance = distances[i - startIndex];

      if (
        targetDistance <= passedDistance + segmentDistance ||
        i === endIndex - 1
      ) {
        const segmentProgress = segmentDistance === 0
          ? 1
          : Math.max(
              0,
              Math.min(
                1,
                (targetDistance - passedDistance) / segmentDistance
              )
            );

        const start = stops[i];
        const end = stops[i + 1];

        return {
          lat: start.lat + (end.lat - start.lat) * segmentProgress,
          lng: start.lng + (end.lng - start.lng) * segmentProgress,
          arrived: false,
          nextStopIndex: i + 1,
          currentStopIndex:
            currentTime === t1 ? startIndex :
            currentTime === t2 ? endIndex :
            null
        };
      }

      passedDistance += segmentDistance;
    }
  }

  return null;
}

// -------------------------------------
// バス個別の運行情報
// -------------------------------------

function createBusPopupHTML(trip, position) {
  const stops = getTripStops(trip);

  let currentLocation = "";
  let nextStop = "";

  if (position.arrived) {
    currentLocation = "終点に到着";
    nextStop = "なし";

  } else if (
    position.currentStopIndex !== null &&
    position.currentStopIndex !== undefined
  ) {
    const index = position.currentStopIndex;

    currentLocation = `停車中：${stops[index].name}`;
    nextStop = stops[index + 1]
      ? stops[index + 1].name
      : "なし";

  } else {
    currentLocation = "停留所間を走行中";

    nextStop = stops[position.nextStopIndex]
      ? stops[position.nextStopIndex].name
      : "なし";
  }

  const statusText = position.arrived
    ? "到着済み"
    : "運行中";

  return `
    <div style="min-width:190px; line-height:1.8;">
      <strong style="font-size:16px;">
       　🚌 ${getTripRouteName(trip)}（${trip.direction}）
      </strong>

      <hr>

      <div>
        <span style="color:#64748b;">発車時刻</span><br>
        <strong>${trip.departure}</strong>
      </div>

      <div>
        <span style="color:#64748b;">行き先</span><br>
        <strong>${trip.destination}</strong>
      </div>

      <div>
        <span style="color:#64748b;">運行状態</span><br>
        <strong>${statusText}</strong>
      </div>

      <div>
        <span style="color:#64748b;">現在地</span><br>
        ${currentLocation}
      </div>

      <div>
        <span style="color:#64748b;">次の停留所</span><br>
        <strong>${nextStop}</strong>
      </div>
    </div>
  `;
}

// バスマーカーを作成・更新
function updateAllBuses() {
  if (!map) return;

  const currentTime = getCurrentTime();
  let activeCount = 0;

  trips.forEach(trip => {
    const position = getTripPosition(trip, currentTime);

    let marker = busMarkers.get(trip.id);

    if (!position) {
      if (marker && map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
      return;
    }

    // マーカーがなければ新規作成
    if (!marker) {
      marker = L.marker(
        [position.lat, position.lng],
        {
          icon: busIcon,
          zIndexOffset: 1000
        }
      );

      marker.bindTooltip(
        `${getTripRouteName(trip)} ${trip.direction} ${trip.departure}発`
      );

      // クリック時に個別情報を表示
      marker.bindPopup("");

      busMarkers.set(trip.id, marker);
    }

    marker.setLatLng([
      position.lat,
      position.lng
    ]);

    // 最新の運行情報に更新
    marker.setPopupContent(
      createBusPopupHTML(trip, position)
    );

    if (!map.hasLayer(marker)) {
      marker.addTo(map);
    }

    activeCount++;
  });

  updateBusStatus(currentTime, activeCount);
}


// -------------------------------------
// 10. 運行コントロール画面
// -------------------------------------

function createBusControls() {
  const mapTop = document.querySelector(".map-top");

  if (!mapTop) return;

  // 既存パネルがあれば削除
  const oldPanel = document.getElementById("busDemoControls");

  if (oldPanel) oldPanel.remove();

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
        ${formatDemoTime(simulationStart)}
      </span>
    </div>

    <input
      id="busTimeSlider"
      type="range"
      min="0"
      max="${simulationEnd - simulationStart}"
      step="0.1"
      value="0"
      style="width:100%; cursor:pointer;"
    >

    <div style="width:100%; display:flex; justify-content:space-between; font-size:12px; color:#64748b;">
      <span>${formatDemoTime(simulationStart)}</span>
      <span>${formatDemoTime(simulationEnd)}</span>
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
      運行待機中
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

  document.getElementById("busReset")
    .addEventListener("click", resetBus);

  document.getElementById("busSpeed")
    .addEventListener("change", event => {
      playbackSpeed = Number(event.target.value);
    });

  document.getElementById("busTimeSlider")
    .addEventListener("input", event => {
      pauseBus();

      elapsedMinutes = Number(event.target.value);

      updateAllBuses();
      syncTimeSlider();
    });
}

// -------------------------------------
// 11. 時刻表示
// -------------------------------------

function updateBusStatus(currentTime, activeCount) {
  const status = document.getElementById("busStatus");

  if (!status) return;

  status.textContent =
    `${formatDemoTime(currentTime)} ｜ 運行中 ${activeCount}台`;
}

function syncTimeSlider() {
  const slider = document.getElementById("busTimeSlider");
  const label = document.getElementById("busTimeLabel");

  if (slider) {
    slider.value = elapsedMinutes;
  }

  if (label) {
    label.textContent = formatDemoTime(getCurrentTime());
  }
}

// -------------------------------------
// 12. 全バスを動かす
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

  const totalMinutes = simulationEnd - simulationStart;

  if (elapsedMinutes >= totalMinutes) {
    elapsedMinutes = totalMinutes;

    isPlaying = false;
    animationFrame = null;
    previousFrameTime = null;

    updateAllBuses();
    syncTimeSlider();

    return;
  }

  updateAllBuses();
  syncTimeSlider();

  animationFrame = requestAnimationFrame(animateBus);
}

// -------------------------------------
// 13. 再生
// -------------------------------------

function startBus() {
  if (!map || isPlaying) return;

  const totalMinutes = simulationEnd - simulationStart;

  if (elapsedMinutes >= totalMinutes) {
    elapsedMinutes = 0;
  }

  updateAllBuses();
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
}

// -------------------------------------
// 15. リセット
// -------------------------------------

function resetBus() {
  pauseBus();

  elapsedMinutes = 0;

  updateAllBuses();
  syncTimeSlider();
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
    // -------------------------------------
    // 1. 路線・停留所データの読み込み
    // -------------------------------------

    const [stopsResponse, routesResponse, timetableResponse] =
      await Promise.all([
        fetch("./data/stops.json"),
        fetch("./data/routes.json"),
        fetch("./data/timetables.json")
      ]);

    if (!stopsResponse.ok) {
      throw new Error("停留所データを読み込めません");
    }

    if (!routesResponse.ok) {
      throw new Error("路線データを読み込めません");
    }

    if (!timetableResponse.ok) {
      throw new Error("時刻表データを読み込めません");
    }

    const stopsData = await stopsResponse.json();
    const routesData = await routesResponse.json();
    const timetableData = await timetableResponse.json();
    console.log("時刻表の路線一覧:", Object.keys(timetableData.routes));
    console.log("深江線データ:", timetableData.routes.fukae_inner); 

    // -------------------------------------
    // 2. 路線データの組み立て
    // -------------------------------------

    routes = Object.values(routesData.routes).map(route => ({
      ...route,
      stops: route.stops.map(stopId => {
        const stop = stopsData.stops[stopId];

        if (!stop) {
          throw new Error(
            `停留所データが見つかりません: ${stopId}`
          );
        }

        return {
          ...stop,
          id: stopId
        };
      })
    }));

    if (routes.length === 0) {
      throw new Error("路線データがありません");
    }

    // -------------------------------------
    // 3. 時刻表データの取得
    // -------------------------------------

   
const data = timetableData;

trips = [];

Object.entries(data.routes).forEach(([routeId, routeData]) => {
  const downTrips = routeData.trips || [];
  const upTrips = routeData.upTrips || [];

  downTrips.forEach(trip => {
    trips.push({
      ...trip,
      routeId,
      direction: trip.direction || routeData.direction || "下り"
    });
  });

  upTrips.forEach(trip => {
    trips.push({
      ...trip,
      routeId,
      direction: trip.direction || "上り"
    });
  });
});

    if (!trips || trips.length === 0) {
      throw new Error("時刻表データがありません");
    }

    // -------------------------------------
    // 4. 時刻表の確認
    // -------------------------------------

    trips.forEach(trip => {
      const stops = getTripStops(trip);

      if (trip.stopTimes.length !== stops.length) {
        throw new Error(
          `${trip.id} の停留所数が一致しません`
        );
      }
    });

    // -------------------------------------
    // 5. シミュレーション時刻の計算
    // -------------------------------------

    simulationStart = Math.min(
      ...trips.map(trip => timeToMinutes(trip.departure))
    );

    simulationEnd = Math.max(
      ...trips.map(trip => {
        const validTimes = trip.stopTimes
          .filter(time => time !== null)
          .map(timeToMinutes);

        return Math.max(...validTimes);
      })
    );

    // -------------------------------------
    // 6. 地図の初期化
    // -------------------------------------

    if (map) {
      routes.forEach(createRoute);

      createRouteList();

      createBusControls();

      updateAllBuses();
      syncTimeSlider();

      requestAnimationFrame(() => {
        refreshMapSize();
        fitRouteBounds();
      });

      window.addEventListener("resize", refreshMapSize);

      console.log("BusMap Itoshima 起動");
      console.log("路線JSON読み込み成功:", routes.length);
      console.log("停留所JSON読み込み成功");
      console.log("時刻表JSON読み込み成功");
      console.log(
       "下り便数:",
         trips.filter(trip => trip.direction === "下り").length
        );

    console.log(
       "上り便数:",
       trips.filter(trip => trip.direction === "上り").length
       );
      console.log("登録便数:", trips.length);
      console.log(
  "深江線の登録便:",
  trips.filter(trip => trip.routeId.startsWith("fukae"))
);

console.log(
  "深江線の便数:",
  trips.filter(trip => trip.routeId.startsWith("fukae")).length
);
      console.log("運行開始:", formatDemoTime(simulationStart));
      console.log("運行終了:", formatDemoTime(simulationEnd));
    }

  } catch (error) {
    console.error("初期化エラー:", error);
  }
}

initializeApp();
