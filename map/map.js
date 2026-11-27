(() => {
  const initialCenter = [34.939768, 137.120134];
  const map = L.map("map").setView(initialCenter, 11);
  const status = document.getElementById("map-status");
  const search = document.getElementById("spot-search");
  const searchToggle = document.getElementById("toggle-spot-search");
  const searchToggleLabel = document.getElementById("search-toggle-label");
  const mapTools = document.querySelector(".map-tools");
  const showAllButton = document.getElementById("show-all-spots");
  const locateButton = document.getElementById("locate-me");
  const spotDetails = document.getElementById("spot-details");
  const spotDetailsTitle = document.getElementById("spot-details-title");
  const spotDetailsBody = document.getElementById("spot-details-body");
  const closeSpotDetailsButton = document.getElementById("close-spot-details");
  const areaListPanel = document.getElementById("area-list-panel");
  const areaListToggle = document.getElementById("toggle-area-list");
  const closeAreaListButton = document.getElementById("close-area-list");
  const areaListBody = document.getElementById("area-list-body");
  const areaListGroups = document.getElementById("area-list-groups");
  const markerGroup = L.markerClusterGroup();
  const spots = [];
  const spotMarkers = new Map();
  const japaneseRegions = [
    { name: "北海道", prefectures: ["北海道"] },
    {
      name: "東北",
      prefectures: ["青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"],
    },
    {
      name: "関東",
      prefectures: ["茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県"],
    },
    { name: "甲信越", prefectures: ["新潟県", "山梨県", "長野県"] },
    { name: "北陸", prefectures: ["富山県", "石川県", "福井県"] },
    { name: "東海", prefectures: ["岐阜県", "静岡県", "愛知県", "三重県"] },
    {
      name: "近畿",
      prefectures: ["滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"],
    },
    {
      name: "中国",
      prefectures: ["鳥取県", "島根県", "岡山県", "広島県", "山口県"],
    },
    { name: "四国", prefectures: ["徳島県", "香川県", "愛媛県", "高知県"] },
    {
      name: "九州・沖縄",
      prefectures: [
        "福岡県",
        "佐賀県",
        "長崎県",
        "熊本県",
        "大分県",
        "宮崎県",
        "鹿児島県",
        "沖縄県",
      ],
    },
  ];
  let spotsLoaded = false;
  let selectedSpot = null;
  let selectedMarker = null;
  const minimumXLoadingMs = 350;
  let xWidgetsPromise = null;
  let currentLocationMarker = null;
  let currentAccuracyCircle = null;

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  map.addLayer(markerGroup);
  L.DomEvent.disableClickPropagation(spotDetails);
  L.DomEvent.disableScrollPropagation(spotDetailsBody);
  L.DomEvent.disableClickPropagation(areaListPanel);
  L.DomEvent.disableScrollPropagation(areaListBody);
  L.DomEvent.disableClickPropagation(locateButton);

  map.on("locationfound", (event) => {
    if (currentAccuracyCircle) map.removeLayer(currentAccuracyCircle);
    if (currentLocationMarker) map.removeLayer(currentLocationMarker);

    currentAccuracyCircle = L.circle(event.latlng, {
      radius: event.accuracy,
      color: "#1769e0",
      fillColor: "#1769e0",
      fillOpacity: 0.15,
      weight: 2,
    }).addTo(map);
    currentLocationMarker = L.circleMarker(event.latlng, {
      radius: 8,
      color: "#fff",
      fillColor: "#1769e0",
      fillOpacity: 1,
      weight: 3,
    }).addTo(map);
    status.textContent = `現在地を表示しました（推定誤差 約${Math.round(event.accuracy)}m）。`;
  });

  map.on("locationerror", (event) => {
    if (event.code === 1) {
      status.textContent = "位置情報が許可されていません。ブラウザーのサイト設定をご確認ください。";
    } else if (event.code === 3) {
      status.textContent = "位置情報の取得がタイムアウトしました。通信環境を確認して再試行してください。";
    } else {
      status.textContent = "位置情報を取得できませんでした。端末の位置情報設定をご確認ください。";
    }
  });

  function safeHttpsUrl(value) {
    if (typeof value !== "string") return null;

    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  function getMapLinks(spot) {
    const [longitude, latitude] = spot.geometry.coordinates;
    const coordinates = `${latitude},${longitude}`;
    const googleMapsUrl = new URL("https://www.google.com/maps/search/");
    googleMapsUrl.searchParams.set("api", "1");
    googleMapsUrl.searchParams.set("query", coordinates);

    const links = [
      {
        label: "Googleマップで開く",
        url: googleMapsUrl.href,
        external: true,
      },
    ];
    const userAgent = navigator.userAgent || "";
    const isAppleMobile =
      /iPhone|iPad|iPod/i.test(userAgent) ||
      (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1);

    if (isAppleMobile) {
      const appleMapsUrl = new URL("https://maps.apple.com/");
      appleMapsUrl.searchParams.set("ll", coordinates);
      appleMapsUrl.searchParams.set("q", spot.properties.name);
      links.push({
        label: "Appleマップで開く",
        url: appleMapsUrl.href,
        external: true,
      });
    } else if (/Android/i.test(userAgent)) {
      const query = new URLSearchParams({
        q: `${coordinates}(${spot.properties.name})`,
      });
      links.push({
        label: "地図アプリで開く",
        url: `geo:${coordinates}?${query}`,
        external: false,
      });
    }

    return links;
  }

  function getXPostId(value) {
    const safeUrl = safeHttpsUrl(value);
    if (!safeUrl) return null;

    const url = new URL(safeUrl);
    const allowedHosts = [
      "x.com",
      "www.x.com",
      "twitter.com",
      "www.twitter.com",
      "mobile.twitter.com",
    ];
    if (!allowedHosts.includes(url.hostname.toLowerCase())) return null;

    const match = url.pathname.match(/^\/[^/]+\/status\/(\d+)(?:\/|$)/i);
    return match ? match[1] : null;
  }

  function loadXWidgets() {
    if (window.twttr && window.twttr.widgets?.createTweet) {
      return Promise.resolve(window.twttr);
    }

    if (!xWidgetsPromise) {
      xWidgetsPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://platform.twitter.com/widgets.js";
        script.async = true;
        script.addEventListener(
          "load",
          () => {
            if (window.twttr && window.twttr.widgets?.createTweet) {
              resolve(window.twttr);
            } else {
              reject(new Error("Xの埋め込み機能を初期化できませんでした。"));
            }
          },
          { once: true },
        );
        script.addEventListener(
          "error",
          () => reject(new Error("Xの投稿を読み込めませんでした。")),
          { once: true },
        );
        document.head.append(script);
      }).catch((error) => {
        xWidgetsPromise = null;
        throw error;
      });
    }

    return xWidgetsPromise;
  }

  function showXPostLink(post) {
    const link = document.createElement("a");
    link.href = post.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Xで投稿を開く";
    post.target.replaceChildren(link);
  }

  async function renderXEmbeds(posts) {
    const pendingPosts = posts.filter((post) => post.state === "idle");
    if (pendingPosts.length === 0) return;

    const loadingStartedAt = performance.now();
    for (const post of pendingPosts) {
      post.state = "loading";
      post.status.textContent = "X投稿を読み込んでいます。";
    }

    try {
      const widgets = await loadXWidgets();
      for (const post of pendingPosts) {
        try {
          const embeddedPost = await widgets.widgets.createTweet(
            post.id,
            post.target,
            { lang: "ja", dnt: true },
          );
          if (!embeddedPost) showXPostLink(post);
        } catch (error) {
          console.error(error);
          showXPostLink(post);
        }
      }
    } catch (error) {
      console.error(error);
      for (const post of pendingPosts) showXPostLink(post);
    }

    const elapsedMs = performance.now() - loadingStartedAt;
    if (elapsedMs < minimumXLoadingMs) {
      await new Promise((resolve) =>
        window.setTimeout(resolve, minimumXLoadingMs - elapsedMs),
      );
    }

    for (const post of pendingPosts) {
      post.state = "loaded";
      post.status.remove();
    }
  }

  function createSpotContent(spot) {
    const container = document.createElement("div");
    container.className = "spot-details-content";
    const xPosts = [];

    const mapLinks = document.createElement("nav");
    mapLinks.className = "spot-map-links";
    mapLinks.setAttribute("aria-label", "地図アプリで開く");
    for (const mapLink of getMapLinks(spot)) {
      const link = document.createElement("a");
      link.href = mapLink.url;
      link.textContent = mapLink.label;
      if (mapLink.external) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      mapLinks.append(link);
    }
    container.append(mapLinks);

    if (spot.properties.note) {
      const note = document.createElement("p");
      note.textContent = spot.properties.note;
      container.append(note);
    }

    for (const imageUrl of spot.properties.images) {
      const safeUrl = safeHttpsUrl(imageUrl);
      if (!safeUrl) continue;

      const image = document.createElement("img");
      image.src = safeUrl;
      image.alt = spot.properties.name;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      container.append(image);
    }

    const safeLinks = spot.properties.links
      .map(safeHttpsUrl)
      .filter(Boolean);
    const otherLinks = [];
    const seenPostIds = new Set();
    for (const linkUrl of safeLinks) {
      const postId = getXPostId(linkUrl);
      if (postId) {
        if (!seenPostIds.has(postId)) {
          seenPostIds.add(postId);
          const element = document.createElement("div");
          element.className = "x-embed";
          const status = document.createElement("p");
          status.className = "x-embed-status";
          status.setAttribute("role", "status");
          status.setAttribute("aria-live", "polite");
          status.textContent = "X投稿を読み込んでいます。";
          const target = document.createElement("div");
          target.className = "x-embed-target";
          element.append(status, target);
          container.append(element);
          xPosts.push({
            id: postId,
            url: linkUrl,
            element,
            status,
            target,
            state: "idle",
          });
        }
      } else {
        otherLinks.push(linkUrl);
      }
    }

    if (otherLinks.length > 0) {
      const list = document.createElement("ul");
      for (const linkUrl of otherLinks) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = linkUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "関連リンクを開く";
        item.append(link);
        list.append(item);
      }
      container.append(list);
    }

    return { container, xPosts };
  }

  function createAreaDetails(label, areaSpots, className = "area-list-group") {
    const details = document.createElement("details");
    details.className = className;
    const summary = document.createElement("summary");
    summary.textContent = `${label}（${areaSpots.length}件）`;
    details.append(summary);
    return details;
  }

  function createAreaSpotList(areaSpots) {
    const list = document.createElement("ul");
    list.className = "area-list-spots";
    const sortedSpots = [...areaSpots].sort((first, second) =>
      first.properties.name.localeCompare(second.properties.name, "ja"),
    );
    for (const spot of sortedSpots) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.className = "area-list-spot";
      button.type = "button";
      button.textContent = spot.properties.name;
      button.addEventListener("click", () => navigateToSpot(spot));
      item.append(button);
      list.append(item);
    }
    return list;
  }

  function renderAreaList() {
    const groups = document.createDocumentFragment();
    const japaneseSpots = spots.filter(
      (spot) => spot.properties.location.country === "日本",
    );

    if (japaneseSpots.length > 0) {
      const japanSection = document.createElement("section");
      japanSection.className = "area-list-section";
      const japanHeading = document.createElement("h3");
      japanHeading.textContent = "日本";
      japanSection.append(japanHeading);

      const okazakiSpots = japaneseSpots.filter(
        (spot) => spot.properties.location.municipality === "岡崎市",
      );
      if (okazakiSpots.length > 0) {
        const okazakiGroup = createAreaDetails("岡崎市", okazakiSpots);
        okazakiGroup.append(createAreaSpotList(okazakiSpots));
        japanSection.append(okazakiGroup);
      }

      for (const region of japaneseRegions) {
        const regionSpots = japaneseSpots.filter(
          (spot) =>
            spot.properties.location.municipality !== "岡崎市" &&
            spot.properties.location.region === region.name,
        );
        if (regionSpots.length === 0) continue;

        const regionGroup = createAreaDetails(`${region.name}地方`, regionSpots);
        for (const prefecture of region.prefectures) {
          const prefectureSpots = regionSpots.filter(
            (spot) => spot.properties.location.prefecture === prefecture,
          );
          if (prefectureSpots.length === 0) continue;

          const prefectureGroup = createAreaDetails(
            prefecture,
            prefectureSpots,
            "area-list-subgroup",
          );
          prefectureGroup.append(createAreaSpotList(prefectureSpots));
          regionGroup.append(prefectureGroup);
        }

        const listedPrefectures = new Set(region.prefectures);
        const unlistedPrefectureSpots = regionSpots.filter(
          (spot) => !listedPrefectures.has(spot.properties.location.prefecture),
        );
        if (unlistedPrefectureSpots.length > 0) {
          const unlistedGroup = createAreaDetails(
            "都道府県未分類",
            unlistedPrefectureSpots,
            "area-list-subgroup",
          );
          unlistedGroup.append(createAreaSpotList(unlistedPrefectureSpots));
          regionGroup.append(unlistedGroup);
        }

        japanSection.append(regionGroup);
      }

      const listedRegions = new Set(japaneseRegions.map((region) => region.name));
      const unlistedRegionSpots = japaneseSpots.filter(
        (spot) =>
          spot.properties.location.municipality !== "岡崎市" &&
          !listedRegions.has(spot.properties.location.region),
      );
      if (unlistedRegionSpots.length > 0) {
        const unlistedGroup = createAreaDetails(
          "地域未分類",
          unlistedRegionSpots,
        );
        unlistedGroup.append(createAreaSpotList(unlistedRegionSpots));
        japanSection.append(unlistedGroup);
      }

      groups.append(japanSection);
    }

    const countryNames = [
      ...new Set(
        spots
          .map((spot) => spot.properties.location.country)
          .filter(
            (country) => country !== "日本" && country !== "分類未設定",
          ),
      ),
    ].sort((first, second) => first.localeCompare(second, "ja"));

    if (countryNames.length > 0) {
      const overseasSection = document.createElement("section");
      overseasSection.className = "area-list-section";
      const overseasHeading = document.createElement("h3");
      overseasHeading.textContent = "海外";
      overseasSection.append(overseasHeading);

      for (const country of countryNames) {
        const countrySpots = spots.filter(
          (spot) => spot.properties.location.country === country,
        );
        const countryGroup = createAreaDetails(country, countrySpots);
        countryGroup.append(createAreaSpotList(countrySpots));
        overseasSection.append(countryGroup);
      }

      groups.append(overseasSection);
    }

    const unclassifiedSpots = spots.filter(
      (spot) => spot.properties.location.country === "分類未設定",
    );
    if (unclassifiedSpots.length > 0) {
      const unclassifiedSection = document.createElement("section");
      unclassifiedSection.className = "area-list-section";
      const unclassifiedHeading = document.createElement("h3");
      unclassifiedHeading.textContent = "分類未設定";
      unclassifiedSection.append(unclassifiedHeading);
      unclassifiedSection.append(
        createAreaSpotList(unclassifiedSpots),
      );
      groups.append(unclassifiedSection);
    }

    areaListGroups.replaceChildren(groups);
  }

  function closeAreaList(restoreFocus = true) {
    if (!areaListPanel.classList.contains("is-open")) return;

    areaListPanel.classList.remove("is-open");
    areaListPanel.setAttribute("aria-hidden", "true");
    areaListPanel.inert = true;
    areaListToggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) areaListToggle.focus({ preventScroll: true });
  }

  function openAreaList() {
    if (spotDetails.classList.contains("is-open")) closeSpotDetails();

    areaListPanel.inert = false;
    areaListPanel.setAttribute("aria-hidden", "false");
    areaListPanel.classList.add("is-open");
    areaListToggle.setAttribute("aria-expanded", "true");
    closeAreaListButton.focus({ preventScroll: true });
  }

  function closeSpotDetails() {
    if (!spotDetails.classList.contains("is-open")) return;

    spotDetails.classList.remove("is-open");
    spotDetails.setAttribute("aria-hidden", "true");
    spotDetails.inert = true;

    const markerElement = selectedMarker?.getElement();
    selectedSpot = null;
    selectedMarker = null;
    markerElement?.focus();
  }

  function openSpotDetails(spot, details, marker) {
    if (areaListPanel.classList.contains("is-open")) closeAreaList(false);

    const wasOpen = spotDetails.classList.contains("is-open");
    selectedSpot = spot;
    selectedMarker = marker;
    spotDetailsTitle.textContent = spot.properties.name;
    spotDetailsBody.replaceChildren(details.container);
    spotDetails.inert = false;
    spotDetails.setAttribute("aria-hidden", "false");
    spotDetails.classList.add("is-open");

    if (!wasOpen && window.matchMedia("(max-width: 720px)").matches) {
      map.panTo(marker.getLatLng(), { animate: false });
      map.panBy([0, -Math.round(map.getSize().y * 0.2)], {
        animate: false,
      });
    }

    closeSpotDetailsButton.focus({ preventScroll: true });
    renderXEmbeds(details.xPosts);
  }

  function navigateToSpot(spot) {
    closeAreaList(false);
    if (search.value) {
      search.value = "";
      updateMarkers();
    }

    const marker = spotMarkers.get(spot);
    if (!marker) {
      status.textContent = `「${spot.properties.name}」のマーカーを表示できませんでした。`;
      return;
    }

    const target = marker.getLatLng();
    const targetZoom = 16;
    const showDetails = () =>
      openSpotDetails(spot, createSpotContent(spot), marker);
    if (
      map.getZoom() === targetZoom &&
      map.getCenter().distanceTo(target) < 1
    ) {
      showDetails();
      return;
    }

    map.once("moveend", showDetails);
    map.flyTo(target, targetZoom, { duration: 0.6 });
  }

  closeSpotDetailsButton.addEventListener("click", closeSpotDetails);
  areaListToggle.addEventListener("click", () => {
    if (areaListPanel.classList.contains("is-open")) {
      closeAreaList();
    } else {
      openAreaList();
    }
  });
  closeAreaListButton.addEventListener("click", () => closeAreaList());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (areaListPanel.classList.contains("is-open")) {
        closeAreaList();
      } else {
        closeSpotDetails();
      }
    }
  });

  function showSpotLabel(marker, verticalOffset) {
    const tooltip = marker.getTooltip();
    tooltip.options.direction = "top";
    tooltip.options.offset = L.point(0, verticalOffset);
    marker.closeTooltip();
    marker.openTooltip();

    const element = tooltip.getElement();
    if (!element) return;

    const mapBounds = map.getContainer().getBoundingClientRect();
    const labelBounds = element.getBoundingClientRect();
    let direction = "top";
    let offset = L.point(0, verticalOffset);
    if (labelBounds.right > mapBounds.right - 4) {
      direction = "left";
      offset = L.point(-8, 0);
    } else if (labelBounds.left < mapBounds.left + 4) {
      direction = "right";
      offset = L.point(8, 0);
    } else if (labelBounds.top < mapBounds.top + 4) {
      direction = "bottom";
      offset = L.point(0, 8);
    }

    if (direction !== "top") {
      tooltip.options.direction = direction;
      tooltip.options.offset = offset;
      marker.closeTooltip();
      marker.openTooltip();
    }

    const adjustedBounds = element.getBoundingClientRect();
    const horizontalCorrection =
      adjustedBounds.right > mapBounds.right - 4
        ? mapBounds.right - 4 - adjustedBounds.right
        : adjustedBounds.left < mapBounds.left + 4
          ? mapBounds.left + 4 - adjustedBounds.left
          : 0;
    const verticalCorrection =
      adjustedBounds.bottom > mapBounds.bottom - 4
        ? mapBounds.bottom - 4 - adjustedBounds.bottom
        : adjustedBounds.top < mapBounds.top + 4
          ? mapBounds.top + 4 - adjustedBounds.top
          : 0;

    if (horizontalCorrection !== 0 || verticalCorrection !== 0) {
      tooltip.options.offset = L.point(
        offset.x + horizontalCorrection,
        offset.y + verticalCorrection,
      );
      marker.closeTooltip();
      marker.openTooltip();
    }
  }

  function updateSpotLabels(spiderfiedMarkers = []) {
    const spiderfiedIndexes = new Map(
      spiderfiedMarkers.map((marker, index) => [marker, index]),
    );
    for (const marker of markerGroup.getLayers()) {
      if (map.hasLayer(marker)) {
        const index = spiderfiedIndexes.get(marker);
        const verticalOffset = index !== undefined && index % 2 === 1 ? -54 : -24;
        showSpotLabel(marker, verticalOffset);
      } else {
        marker.closeTooltip();
      }
    }
  }

  map.on("zoomend", () => updateSpotLabels());
  markerGroup.on("spiderfied", (event) => updateSpotLabels(event.markers));
  markerGroup.on("unspiderfied", () => updateSpotLabels());

  function updateSpotCount() {
    if (!spotsLoaded) return;

    const bounds = map.getBounds();
    const visibleCount = markerGroup
      .getLayers()
      .filter((marker) => bounds.contains(marker.getLatLng())).length;
    status.textContent = `${visibleCount} / ${spots.length} 件を表示しています。`;
  }

  map.on("moveend", () => {
    updateSpotLabels();
    updateSpotCount();
  });

  function updateMarkers(query = "") {
    const normalizedQuery = query.trim().toLocaleLowerCase("ja");
    const visibleSpots = spots.filter((spot) =>
      spot.properties.name.toLocaleLowerCase("ja").includes(normalizedQuery),
    );

    if (selectedSpot && !visibleSpots.includes(selectedSpot)) {
      closeSpotDetails();
    }
    markerGroup.clearLayers();
    spotMarkers.clear();
    for (const spot of visibleSpots) {
      const [longitude, latitude] = spot.geometry.coordinates;
      const marker = L.marker([latitude, longitude]);
      const label = document.createElement("span");
      label.textContent = spot.properties.name;
      marker.bindTooltip(label, {
        direction: "top",
        offset: [0, -24],
        opacity: 1,
        permanent: true,
        interactive: false,
        className: "spot-name-tooltip",
      });
      const details = createSpotContent(spot);
      marker.on("click", () => openSpotDetails(spot, details, marker));
      markerGroup.addLayer(marker);
      spotMarkers.set(spot, marker);
    }
    updateSpotLabels();
    updateSpotCount();
  }

  async function loadSpots() {
    const response = await fetch("./data/spots.geojson");
    if (!response.ok) {
      throw new Error(`スポットデータを取得できませんでした (${response.status})`);
    }

    const data = await response.json();
    if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
      throw new Error("スポットデータの形式が正しくありません。");
    }

    for (const feature of data.features) {
      const properties = feature && feature.properties;
      const coordinates = feature && feature.geometry && feature.geometry.coordinates;
      if (
        !feature ||
        feature.type !== "Feature" ||
        !feature.geometry ||
        feature.geometry.type !== "Point" ||
        !Array.isArray(coordinates) ||
        coordinates.length < 2 ||
        !Number.isFinite(coordinates[0]) ||
        !Number.isFinite(coordinates[1]) ||
        coordinates[0] < -180 ||
        coordinates[0] > 180 ||
        coordinates[1] < -90 ||
        coordinates[1] > 90 ||
        !properties ||
        typeof properties.name !== "string" ||
        !Array.isArray(properties.links) ||
        !Array.isArray(properties.images)
      ) {
        throw new Error("スポットデータに不正な地点が含まれています。");
      }

      const location = properties.location &&
        typeof properties.location === "object"
        ? properties.location
        : {};
      spots.push({
        ...feature,
        properties: {
          ...properties,
          note: typeof properties.note === "string" ? properties.note : "",
          links: properties.links,
          images: properties.images,
          location: {
            country:
              typeof location.country === "string" && location.country.trim()
                ? location.country.trim()
                : "分類未設定",
            region: typeof location.region === "string" ? location.region.trim() : "",
            prefecture:
              typeof location.prefecture === "string"
                ? location.prefecture.trim()
                : "",
            municipality:
              typeof location.municipality === "string"
                ? location.municipality.trim()
                : "",
          },
        },
      });
    }

    spotsLoaded = true;
    renderAreaList();
    updateMarkers();
  }

  searchToggle.addEventListener("click", () => {
    const isExpanded = mapTools.classList.toggle("search-open");
    searchToggle.setAttribute("aria-expanded", String(isExpanded));
    searchToggleLabel.textContent = isExpanded ? "検索を閉じる" : "スポット検索";
    if (isExpanded) search.focus();
  });
  search.addEventListener("input", () => updateMarkers(search.value));
  locateButton.addEventListener("click", () => {
    if (!window.isSecureContext) {
      status.textContent =
        "現在地表示にはHTTPS接続が必要です。現在のLAN用HTTPプレビューでは利用できません。";
      return;
    }
    if (!navigator.geolocation) {
      status.textContent = "このブラウザーは位置情報に対応していません。";
      return;
    }

    if (currentAccuracyCircle) map.removeLayer(currentAccuracyCircle);
    if (currentLocationMarker) map.removeLayer(currentLocationMarker);
    currentAccuracyCircle = null;
    currentLocationMarker = null;
    status.textContent = "現在地を取得しています。ブラウザーの確認が表示されたら許可してください。";
    map.stopLocate();
    map.locate({
      setView: true,
      maxZoom: 16,
      enableHighAccuracy: true,
      timeout: 15000,
    });
  });
  showAllButton.addEventListener("click", () => {
    if (spots.length === 0) return;
    const bounds = L.latLngBounds(
      spots.map((spot) => [
        spot.geometry.coordinates[1],
        spot.geometry.coordinates[0],
      ]),
    );
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
  });

  loadSpots().catch((error) => {
    console.error(error);
    status.textContent = `地図データを読み込めませんでした: ${error.message}`;
  });
})();
