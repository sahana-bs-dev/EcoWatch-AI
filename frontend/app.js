(function () {
    if (typeof window === "undefined" || typeof document === "undefined") {
        if (typeof module !== "undefined" && module.exports) module.exports = {};
        // Running in non-browser environment (node). No-op gracefully.
        console.warn("frontend/app.js loaded outside browser; aborting initialization.");
        return;
    }

    const { API_BASE_URL, MAPBOX_TOKEN } = window.ECOWATCH_CONFIG;
    const OVERPASS_BROWSER_URL = "https://overpass-api.de/api/interpreter";
    const NOMINATIM_BROWSER_URL = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=in&q=";
    const OPEN_METEO_AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
    const FALLBACK_MYSURU_AREAS = [
        { name: "Metagalli", display_name: "Metagalli, Mysuru, Karnataka, India", lat: 12.3478, lng: 76.6298, type: "Mysuru Area" },
        { name: "Hebbal", display_name: "Hebbal, Mysuru, Karnataka, India", lat: 12.3518, lng: 76.6250, type: "Mysuru Area" },
        { name: "Kuvempunagar", display_name: "Kuvempunagar, Mysuru, Karnataka, India", lat: 12.2927, lng: 76.6268, type: "Mysuru Area" },
        { name: "Vijayanagar", display_name: "Vijayanagar, Mysuru, Karnataka, India", lat: 12.3086, lng: 76.6034, type: "Mysuru Area" },
        { name: "Saraswathipuram", display_name: "Saraswathipuram, Mysuru, Karnataka, India", lat: 12.3044, lng: 76.6313, type: "Mysuru Area" },
        { name: "Gokulam", display_name: "Gokulam, Mysuru, Karnataka, India", lat: 12.3271, lng: 76.6324, type: "Mysuru Area" },
        { name: "Nazarbad", display_name: "Nazarbad, Mysuru, Karnataka, India", lat: 12.2995, lng: 76.6705, type: "Mysuru Area" },
        { name: "Lashkar Mohalla", display_name: "Lashkar Mohalla, Mysuru, Karnataka, India", lat: 12.3071, lng: 76.6535, type: "Mysuru Area" },
        { name: "Jayalakshmipuram", display_name: "Jayalakshmipuram, Mysuru, Karnataka, India", lat: 12.3204, lng: 76.6238, type: "Mysuru Area" },
        { name: "Nanjangud", display_name: "Nanjangud, Mysuru district, Karnataka, India", lat: 12.1176, lng: 76.6840, type: "Town" }
    ];

    const state = {
    dashboard: null,
    isDemoMode: false,
    mysuruAreas: [],
    selectedLat: null,
    selectedLng: null,
    selectedPlaceName: "",
    radius: 10,
    map: null,
    leafletMap: null,
    leafletLayers: [],
    leafletRadiusCircle: null,
    mapLoaded: false,
    satelliteEnabled: false,
    aqiChart: null,
    pollutantChart: null,
    network: null,
    aqiChartType: "line",
    industryMarkers: [],
    stationMarker: null,
    selectionMarker: null,
    simulationTimer: null,
    liveLabels: [],
    placeSearchTimer: null,
    liveAqiOverride: null
};

const elements = {
    placeSearchInput: document.getElementById("placeSearchInput"),
    placeSearchResults: document.getElementById("placeSearchResults"),
    locationSelect: document.getElementById("locationSelect"),
    analyzeBtn: document.getElementById("analyzeBtn"),
    radiusSelect: document.getElementById("radiusSelect"),
    mapViewBtn: document.getElementById("mapViewBtn"),
    networkViewBtn: document.getElementById("networkViewBtn"),
    satelliteToggle: document.getElementById("satelliteToggle"),
    mapPanel: document.getElementById("mapPanel"),
    networkPanel: document.getElementById("networkPanel"),
    currentAqiValue: document.getElementById("currentAqiValue"),
    predictedAqiValue: document.getElementById("predictedAqiValue"),
    aqiChartType: document.getElementById("aqiChartType"),
    ecoScoreValue: document.getElementById("ecoScoreValue"),
    globalComplianceValue: document.getElementById("globalComplianceValue"),
    complianceDetail: document.getElementById("complianceDetail"),
    aqiStatus: document.getElementById("aqiStatus"),
    mapAqiValue: document.getElementById("mapAqiValue"),
    radiusValue: document.getElementById("radiusValue"),
    topPolluterValue: document.getElementById("topPolluterValue"),
    selectedLocationText: document.getElementById("selectedLocationText"),
    recommendationList: document.getElementById("recommendationList"),
    ragQuestion: document.getElementById("ragQuestion"),
    ragAskBtn: document.getElementById("ragAskBtn"),
    ragAnswer: document.getElementById("ragAnswer"),
    ragSources: document.getElementById("ragSources"),
    ragPreviewList: document.getElementById("ragPreviewList"),
    impactList: document.getElementById("impactList"),
    zoneSelectedValue: document.getElementById("zoneSelectedValue"),
    zoneRadiusValue: document.getElementById("zoneRadiusValue"),
    zoneIndustryCount: document.getElementById("zoneIndustryCount"),
    zoneSensitiveCount: document.getElementById("zoneSensitiveCount"),
    nearbyIndustryList: document.getElementById("nearbyIndustryList"),
    nearbyCount: document.getElementById("nearbyCount"),
    complianceList: document.getElementById("complianceList"),
    spreadBars: document.getElementById("spreadBars"),
    rankingList: document.getElementById("rankingList"),
    alertBanner: document.getElementById("alertBanner"),
    alertBannerText: document.getElementById("alertBannerText"),
    alertBannerMeta: document.getElementById("alertBannerMeta"),
    anomalyBadge: document.getElementById("anomalyBadge"),
    mapFallback: document.getElementById("mapFallback")
};

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await loadInitialMysuruAreas();
    await loadDashboard();
    startSimulation();
});

function bindEvents() {
    elements.placeSearchInput.addEventListener("input", onPlaceSearchInput);
    elements.aqiChartType.addEventListener("change", (event) => {
        state.aqiChartType = event.target.value;
        if (state.dashboard) {
            renderCharts(state.dashboard);
        }
    });
    elements.radiusSelect.addEventListener("change", async (event) => {
        state.radius = Number(event.target.value);
        elements.radiusValue.textContent = `${state.radius} km`;
        await loadDashboard();
    });

    elements.locationSelect.addEventListener("change", async (event) => {
        const [lat, lng] = event.target.value.split(",").map(Number);
        state.selectedLat = lat;
        state.selectedLng = lng;
        await loadDashboard();
    });
    elements.analyzeBtn.addEventListener("click", async () => {
        const [lat, lng] = elements.locationSelect.value.split(",").map(Number);
        state.selectedLat = lat;
        state.selectedLng = lng;
        state.selectedPlaceName = elements.locationSelect.options[elements.locationSelect.selectedIndex]?.textContent || "";
        await loadDashboard();
    });

    elements.mapViewBtn.addEventListener("click", () => toggleView("map"));
    elements.networkViewBtn.addEventListener("click", () => toggleView("network"));

    elements.satelliteToggle.addEventListener("click", () => {
        state.satelliteEnabled = !state.satelliteEnabled;
        elements.satelliteToggle.textContent = `Satellite View: ${state.satelliteEnabled ? "On" : "Off"}`;
        if (state.map) {
            state.map.setStyle(
                state.satelliteEnabled
                    ? "mapbox://styles/mapbox/satellite-streets-v12"
                    : "mapbox://styles/mapbox/dark-v11"
            );
            state.map.once("style.load", () => {
                state.mapLoaded = true;
                renderMapLayers();
            });
        }
        if (state.leafletMap) {
            updateLeafletTiles();
        }
    });
    elements.ragAskBtn.addEventListener("click", askRagQuestion);
}

async function loadDashboard() {
    try {
        const data = await getDashboardData();

        state.dashboard = data;
        state.selectedLat = data.selected_location.lat;
        state.selectedLng = data.selected_location.lng;

        populateLocationSelect(data);
        renderDashboard(data);
        initVisualizations(data);
        await runAiChecks(data.pollutants);
    } catch (error) {
        console.error("Failed to load dashboard:", error);
        showBanner("Dashboard data could not be loaded.", "Connection Issue");
    }
}

async function getDashboardData() {
    if (!shouldUseRemoteApi()) {
        state.isDemoMode = true;
        return getDemoDashboard();
    }

    const params = new URLSearchParams({ radius: String(state.radius) });
    if (state.selectedLat !== null && state.selectedLng !== null) {
        params.set("lat", state.selectedLat);
        params.set("lng", state.selectedLng);
    }

    try {
        const response = await fetch(`${API_BASE_URL}/dashboard-data?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Dashboard API failed with ${response.status}`);
        }
        state.isDemoMode = false;
        return await response.json();
    } catch (error) {
        console.warn("Falling back to demo mode:", error);
        state.isDemoMode = true;
        showBanner("Backend not connected. Running built-in demo mode.", "Local Demo");
        return getDemoDashboard();
    }
}

function populateLocationSelect(data) {
    const areaOptions = state.mysuruAreas.map((area) => ({
        label: area.name,
        lat: area.lat,
        lng: area.lng,
        type: "Mysuru Area"
    }));

    const selectedLat = data.selected_location.lat;
    const selectedLng = data.selected_location.lng;
    const publicAreaOptions = (data.public_areas || [])
        .map((area) => ({
            label: area.name,
            lat: area.lat,
            lng: area.lng,
            type: area.type || "Public Area",
            distance: haversineKmBrowser(selectedLat, selectedLng, area.lat, area.lng)
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 12);

    const industryOptions = (data.industries || [])
        .map((industry) => ({
            label: industry.name,
            lat: industry.lat,
            lng: industry.lng,
            type: industry.sector || "Industry",
            distance: haversineKmBrowser(selectedLat, selectedLng, industry.lat, industry.lng)
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 12);

    const groupedOptions = [
        {
            label: "Selected Area",
            options: [
                {
                    label: state.selectedPlaceName || "Selected inspection point",
                    lat: selectedLat,
                    lng: selectedLng,
                    type: "Current Selection"
                }
            ]
        },
        {
            label: "Mysuru Areas",
            options: areaOptions
        },
        {
            label: "Monitoring",
            options: [
                {
                    label: data.monitoring_station?.name || "Central Monitoring Station",
                    lat: data.monitoring_station?.lat || data.map_center.lat,
                    lng: data.monitoring_station?.lng || data.map_center.lng,
                    type: "Monitoring Station"
                }
            ]
        },
        {
            label: "Nearby Public Places",
            options: publicAreaOptions
        },
        {
            label: "Nearby Industries",
            options: industryOptions
        }
    ];

    const uniqueOptions = [];
    const seen = new Set();
    const groupedUniqueOptions = groupedOptions
        .map((group) => {
            const options = [];
            for (const option of group.options) {
                const key = `${option.label}-${option.lat.toFixed(4)}-${option.lng.toFixed(4)}`;
                if (seen.has(key)) continue;
                seen.add(key);
                uniqueOptions.push(option);
                options.push(option);
            }
            return { ...group, options };
        })
        .filter((group) => group.options.length);

    if (!groupedUniqueOptions.length) {
        elements.locationSelect.innerHTML = "";
        return;
    }

    const currentValue = `${data.selected_location.lat},${data.selected_location.lng}`;
    elements.locationSelect.innerHTML = groupedUniqueOptions
        .map((group) => `
            <optgroup label="${escapeHtml(group.label)}">
                ${group.options.map((option) => {
                    const value = `${option.lat},${option.lng}`;
                    const selected = value === currentValue ? "selected" : "";
                    const distanceLabel = Number.isFinite(option.distance) ? ` · ${option.distance.toFixed(1)} km` : "";
                    return `<option value="${value}" ${selected}>${escapeHtml(option.label)} (${escapeHtml(option.type)})${distanceLabel}</option>`;
                }).join("")}
            </optgroup>
        `)
        .join("");

    if (state.selectedPlaceName && elements.placeSearchInput && document.activeElement !== elements.placeSearchInput) {
        elements.placeSearchInput.value = state.selectedPlaceName;
    }
}

async function loadInitialMysuruAreas() {
    if (!shouldUseRemoteApi()) {
        state.mysuruAreas = FALLBACK_MYSURU_AREAS;
        if (!state.selectedPlaceName && state.mysuruAreas.length) {
            const defaultArea = state.mysuruAreas[0];
            state.selectedPlaceName = defaultArea.name;
            state.selectedLat = defaultArea.lat;
            state.selectedLng = defaultArea.lng;
            elements.placeSearchInput.value = defaultArea.name;
        }
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/mysuru-areas`);
        if (!response.ok) {
            throw new Error(`Mysuru areas API failed with ${response.status}`);
        }
        const payload = await response.json();
        state.mysuruAreas = payload.areas || [];
        if (!state.selectedPlaceName && state.mysuruAreas.length) {
            const defaultArea = state.mysuruAreas[0];
            state.selectedPlaceName = defaultArea.name;
            state.selectedLat = defaultArea.lat;
            state.selectedLng = defaultArea.lng;
            elements.placeSearchInput.value = defaultArea.name;
        }
    } catch (error) {
        console.error("Failed to load initial Mysuru areas:", error);
    }
}

function renderDashboard(data) {
    updateSummaryCards(data);
    elements.predictedAqiValue.textContent = Math.round(data.aqi.predicted);
    elements.ecoScoreValue.textContent = data.aqi.eco_score;
    elements.radiusValue.textContent = `${data.selected_location.radius_km} km`;
    elements.topPolluterValue.textContent = data.highest_polluter.name;
    const placeLabel = state.selectedPlaceName ? `${state.selectedPlaceName} | ` : "";
    elements.selectedLocationText.textContent = `${placeLabel}Lat ${data.selected_location.lat.toFixed(4)}, Lng ${data.selected_location.lng.toFixed(4)} within a ${data.selected_location.radius_km} km inspection radius.`;

    renderRecommendations(data.recommendations);
    renderNearbyIndustries(data.nearby_industries);
    renderCompliance(data.compliance);
    renderImpact(data.impact_analysis);
    renderSpread(data.pollution_spread);
    renderRanking(data.ranking);
    renderRagPreview(data.rag_preview || getDemoRagPreview());
    renderCharts(data);
    if (state.isDemoMode) {
        hydrateLiveEntitiesInBrowser(data).catch((error) => {
            console.error("Browser-side entity hydration failed:", error);
        });
        refreshLiveAqiInBrowser(data).catch((error) => {
            console.error("Browser-side AQI refresh failed:", error);
        });
    }
}

function renderRecommendations(items) {
    const actions = buildRecommendationPlan(items, state.dashboard);
    elements.recommendationList.innerHTML = actions
        .map((item, index) => `
            <li class="recommendation-card">
                <div class="recommendation-body">
                    <div class="recommendation-top">
                        <div class="recommendation-copy">
                            <div class="recommendation-headerline">
                                <span class="recommendation-step">Action ${index + 1}</span>
                                <span class="recommendation-tag">${escapeHtml(item.category)}</span>
                            </div>
                            <strong>${escapeHtml(item.title)}</strong>
                        </div>
                        <span class="recommendation-priority priority-${item.priority.toLowerCase()}">${item.priority}</span>
                    </div>
                    <p class="recommendation-helper">${escapeHtml(item.helper)}</p>
                    <div class="recommendation-meta">
                        <span>${escapeHtml(item.owner)}</span>
                        <span>${escapeHtml(item.timeframe)}</span>
                    </div>
                </div>
            </li>
        `)
        .join("");
}

function buildRecommendationPlan(items, dashboard) {
    const aqi = Math.round(dashboard?.aqi?.value || 0);
    const predicted = Math.round(dashboard?.aqi?.predicted || aqi);
    const anomalyText = (elements.anomalyBadge?.textContent || "").toLowerCase();
    const hasSpike = anomalyText.includes("spike");
    const topSource = dashboard?.highest_polluter?.name || "nearby industries";
    const sensitiveZones = (dashboard?.impact_analysis || []).filter((zone) =>
        ["Healthcare", "Education", "Residential"].includes(zone.type)
    );
    const baseActions = [];

    if (aqi >= 200) {
        baseActions.push({
            category: "Emergency Response",
            title: `Reduce operations near ${topSource}`,
            helper: `Current AQI is ${aqi}, so immediate load reduction and tighter stack controls are needed to bring short-term exposure down.`,
            priority: "Immediate",
            owner: "Plant Operations",
            timeframe: "Start in 0-2 hours"
        });
    } else if (aqi >= 130) {
        baseActions.push({
            category: "Preventive Control",
            title: `Run intensified monitoring around ${topSource}`,
            helper: `AQI is ${aqi}, which is inside the warning band. Increase sensor review frequency before the next forecast cycle.`,
            priority: "Priority",
            owner: "Monitoring Team",
            timeframe: "Start this shift"
        });
    }

    if (predicted >= 200) {
        baseActions.push({
            category: "Forecast Action",
            title: `Apply mitigation before AQI reaches ${predicted}`,
            helper: "The forecast suggests the next pollution window may worsen, so scrubber checks and process throttling should happen before the peak.",
            priority: "Immediate",
            owner: "Control Room",
            timeframe: "Before next forecast window"
        });
    }

    if (hasSpike) {
        baseActions.push({
            category: "Anomaly Review",
            title: "Inspect the unusual emission spike",
            helper: "Check venting events, fugitive leaks, recent production changes, and filter performance to identify the abnormal emission source.",
            priority: "Priority",
            owner: "EHS Team",
            timeframe: "Investigate within 4 hours"
        });
    }

    if (sensitiveZones.length) {
        const keyZones = sensitiveZones.slice(0, 3).map((zone) => zone.name).join(", ");
        baseActions.push({
            category: "Public Protection",
            title: "Issue alerts for sensitive nearby zones",
            helper: `Protect exposed locations such as ${keyZones} by issuing advisory messages and limiting outdoor exposure during the active AQI window.`,
            priority: "Priority",
            owner: "City Response Desk",
            timeframe: "Notify within 1 hour"
        });
    }

    baseActions.push({
        category: "Equipment Control",
        title: "Inspect filters, scrubbers, and particulate capture units",
        helper: "Mechanical controls usually provide the quickest reduction in PM and SO2 spikes when AQI remains elevated.",
        priority: aqi >= 180 ? "Priority" : "Advisory",
        owner: "Maintenance Team",
        timeframe: "Review in current cycle"
    });

    baseActions.push({
        category: "Compliance",
        title: "Document the event and log compliance evidence",
        helper: "Record AQI readings, actions taken, affected areas, and response timestamps so the dashboard output is audit-ready.",
        priority: "Advisory",
        owner: "Compliance Officer",
        timeframe: "Close within 24 hours"
    });

    items.forEach((item, index) => {
        baseActions.push({
            category: "Recommended Action",
            title: item.replace(/\.$/, ""),
            helper: index === 0
                ? "This is already present in the recommendation engine and remains relevant for the current risk pattern."
                : "This action supports the current response plan and should be executed after the higher-priority controls.",
            priority: index === 0 ? "Priority" : "Advisory",
            owner: "Operations Team",
            timeframe: index === 0 ? "Execute next" : "Schedule after primary action"
        });
    });

    const seen = new Set();
    return baseActions.filter((action) => {
        const key = action.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).slice(0, 4);
}

function renderNearbyIndustries(items) {
    elements.nearbyCount.textContent = `${items.length} found`;
    if (!items.length) {
        elements.nearbyIndustryList.innerHTML = `<div class="list-card text-sm text-slate-300">No industries detected in the selected radius.</div>`;
        return;
    }

    elements.nearbyIndustryList.innerHTML = items
        .map((item, index) => `
            <div class="list-card industry-item">
                <div class="flex items-center justify-between gap-3">
                    <div class="industry-meta">
                        <p class="text-xs uppercase tracking-[0.2em] text-slate-400">${index === 0 ? "Highest polluter" : "Nearby industry"}</p>
                        <strong class="text-base">${item.name}</strong>
                        <p class="mt-2 text-sm text-slate-500">${item.pollution_level} pollution | ${item.distance_km} km away${item.estimated ? " | estimated risk" : ""}</p>
                    </div>
                    <span class="aqi-pill ${severityClass(item.pollution_level)}">${Math.round(item.aqi)} AQI</span>
                </div>
            </div>
        `)
        .join("");
}

function renderCompliance(items) {
    if (!elements.complianceList) return;
    elements.complianceList.innerHTML = items
        .slice(0, 6)
        .map((item) => `
            <div class="list-card flex items-center justify-between gap-3">
                <div>
                    <strong>${item.name}</strong>
                    <p class="mt-1 text-sm text-slate-300">AQI ${Math.round(item.aqi)}</p>
                </div>
                <span class="text-sm font-semibold ${complianceClass(item.status)}">${statusText(item.status)}</span>
            </div>
        `)
        .join("");
}

function renderImpact(items) {
    renderZoneSnapshot(items);
    if (!items.length) {
        elements.impactList.innerHTML = `<div class="sensitive-empty">No sensitive public zones detected inside the selected radius.</div>`;
        return;
    }

    elements.impactList.innerHTML = items
        .map((item) => `
            <div class="sensitive-zone-card">
                <div class="sensitive-zone-icon">${zoneIcon(item.type)}</div>
                <div class="sensitive-zone-copy">
                    <div class="sensitive-zone-top">
                        <strong>${escapeHtml(item.name)}</strong>
                        <span class="sensitive-risk ${sensitiveRiskClass(item.distance_km)}">${sensitiveRiskLabel(item.distance_km)}</span>
                    </div>
                    <div class="sensitive-zone-meta">
                        <span>${escapeHtml(item.type)}</span>
                        <span>${Number(item.distance_km).toFixed(1)} km away</span>
                    </div>
                </div>
            </div>
        `)
        .join("");
}

function renderZoneSnapshot(items) {
    if (!elements.zoneSelectedValue) return;
    const dashboard = state.dashboard;
    const selected = state.selectedPlaceName || dashboard?.selected_location?.name || "Selected area";
    elements.zoneSelectedValue.textContent = selected;
    elements.zoneRadiusValue.textContent = `${dashboard?.selected_location?.radius_km || state.radius} km`;
    elements.zoneIndustryCount.textContent = dashboard?.nearby_industries?.length || dashboard?.industries?.length || 0;
    elements.zoneSensitiveCount.textContent = items.length;
}

function renderSpread(items) {
    if (!elements.spreadBars) return;
    elements.spreadBars.innerHTML = items
        .map((item) => `
            <div class="spread-row">
                <div class="flex items-center justify-between text-sm text-slate-200">
                    <span>${item.distance_km} km</span>
                    <span>${item.impact_percent}% impact | AQI ${Math.round(item.estimated_aqi)}</span>
                </div>
                <div class="spread-track">
                    <div class="spread-fill" style="width:${item.impact_percent}%"></div>
                </div>
            </div>
        `)
        .join("");
}

function renderRanking(items) {
    if (!elements.rankingList) return;
    elements.rankingList.innerHTML = items
        .map((item, index) => `
            <div class="list-card flex items-center justify-between gap-3">
                <div>
                    <p class="text-xs uppercase tracking-[0.2em] text-slate-400">#${index + 1}</p>
                    <strong>${item.name}</strong>
                </div>
                <div class="text-right">
                    <p class="text-sm font-semibold ${severityClass(item.status)}">${item.status}</p>
                    <p class="text-sm text-slate-300">AQI ${Math.round(item.aqi)}</p>
                </div>
            </div>
        `)
        .join("");
}

function renderCharts(data) {
    const labels = data.history.map((item) => item.timestamp.slice(11, 16));
    const pastSeries = data.history.map((item) => Math.round(item.aqi));
    const currentAqi = Math.round(data.aqi.value);
    const predictedAqi = Math.round(data.aqi.predicted);
    const fullLabels = [...labels, "Now", "Forecast"];
    const trendSeries = [...pastSeries, currentAqi, null];
    const forecastSeries = new Array(labels.length).fill(null).concat([currentAqi, predictedAqi]);
    const pollutantValues = [
        data.pollutants.co2,
        data.pollutants.so2,
        data.pollutants.no2,
        data.pollutants.pm25,
        data.pollutants.pm10
    ];

    if (state.aqiChart) state.aqiChart.destroy();
    if (state.pollutantChart) state.pollutantChart.destroy();

    state.liveLabels = [...labels, "Current", "Predicted"];

    const aqiCtx = document.getElementById("aqiChart").getContext("2d");
    const aqiGradient = aqiCtx.createLinearGradient(0, 0, 0, 320);
    aqiGradient.addColorStop(0, "rgba(53, 163, 74, 0.22)");
    aqiGradient.addColorStop(1, "rgba(53, 163, 74, 0.02)");

    state.aqiChart = new Chart(
        aqiCtx,
        buildForecastChartConfig({
            labels: fullLabels,
            trendSeries,
            forecastSeries,
            aqiGradient,
            range: {
                suggestedMin: Math.max(0, Math.min(...pastSeries, currentAqi, predictedAqi) - 25),
                suggestedMax: Math.max(...pastSeries, currentAqi, predictedAqi) + 25
            }
        })
    );

    state.pollutantChart = new Chart(document.getElementById("pollutantChart"), {
        type: "bar",
        data: {
            labels: ["CO2", "SO2", "NO2", "PM2.5", "PM10"],
            datasets: [
                {
                    label: "Pollutant Load",
                    data: pollutantValues,
                    backgroundColor: ["#2f7a42", "#5b7f57", "#d79d2f", "#e6893d", "#d75d33"],
                    borderRadius: 999,
                    borderSkipped: false,
                    barThickness: 18
                }
            ]
        },
        options: {
            ...chartOptions("Concentration", {
                suggestedMin: 0,
                suggestedMax: Math.max(...pollutantValues) + 40
            }),
            indexAxis: "y",
            plugins: {
                ...chartOptions("Concentration").plugins,
                legend: {
                    display: false
                }
            }
        }
    });
}

function chartOptions(label, range = {}) {
    return {
        maintainAspectRatio: false,
        interaction: {
            mode: "index",
            intersect: false
        },
        plugins: {
            legend: {
                labels: {
                    color: "#445247",
                    usePointStyle: true,
                    boxWidth: 10,
                    boxHeight: 10,
                    font: {
                        family: "Manrope",
                        weight: "700"
                    }
                }
            },
            tooltip: {
                backgroundColor: "rgba(27, 40, 30, 0.94)",
                titleColor: "#fff7ec",
                bodyColor: "#f8f3e8",
                borderColor: "rgba(255,255,255,0.08)",
                borderWidth: 1,
                padding: 12,
                displayColors: true
            }
        },
        scales: {
            x: {
                ticks: {
                    color: "#6f7a6f",
                    font: {
                        family: "Manrope",
                        weight: "600"
                    }
                },
                grid: { color: "rgba(33,73,43,0.08)" }
            },
            y: {
                title: { display: true, text: label, color: "#445247" },
                ticks: {
                    color: "#6f7a6f",
                    font: {
                        family: "Manrope",
                        weight: "600"
                    }
                },
                suggestedMin: range.suggestedMin,
                suggestedMax: range.suggestedMax,
                grid: { color: "rgba(33,73,43,0.08)" }
            }
        }
    };
}

function initVisualizations(data) {
    if (MAPBOX_TOKEN && MAPBOX_TOKEN !== "YOUR_MAPBOX_PUBLIC_TOKEN") {
        elements.mapFallback.classList.add("hidden");
        initMap(data);
    } else {
        initLeafletMap(data);
    }
    initNetwork(data.network);
}

function initLeafletMap(data) {
    elements.mapFallback.classList.add("hidden");
    if (!state.leafletMap) {
        state.leafletMap = L.map("map", {
            zoomControl: true
        }).setView([data.selected_location.lat, data.selected_location.lng], 12);

        updateLeafletTiles();
        state.leafletMap.on("click", async (event) => {
            state.selectedLat = event.latlng.lat;
            state.selectedLng = event.latlng.lng;
            await loadDashboard();
        });
    }
    renderLeafletMap(data);
}

function updateLeafletTiles() {
    if (!state.leafletMap) return;
    state.leafletMap.eachLayer((layer) => {
        if (layer instanceof L.TileLayer) {
            state.leafletMap.removeLayer(layer);
        }
    });

    const url = state.satelliteEnabled
        ? "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    L.tileLayer(url, {
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(state.leafletMap);
}

function renderLeafletMap(data) {
    if (!state.leafletMap) return;
    state.leafletLayers.forEach((layer) => state.leafletMap.removeLayer(layer));
    state.leafletLayers = [];
    if (state.leafletRadiusCircle) {
        state.leafletMap.removeLayer(state.leafletRadiusCircle);
    }

    state.leafletRadiusCircle = L.circle([data.selected_location.lat, data.selected_location.lng], {
        radius: data.selected_location.radius_km * 1000,
        color: "#2f7a42",
        weight: 2,
        fillColor: "#2f7a42",
        fillOpacity: 0.08
    }).addTo(state.leafletMap);

    const selectedMarker = L.marker([data.selected_location.lat, data.selected_location.lng], {
        icon: buildLeafletIcon("selected")
    }).addTo(state.leafletMap);
    selectedMarker.bindPopup(`<strong>Selected zone</strong><br>AQI ${Math.round(data.aqi.value)}`);
    state.leafletLayers.push(selectedMarker);

    data.heatmap.forEach((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        const level = feature.properties.level.toLowerCase();
        const marker = L.marker([lat, lng], {
            icon: buildLeafletIcon(level)
        }).addTo(state.leafletMap);
        marker.bindPopup(`<strong>${escapeHtml(feature.properties.name)}</strong><br>${escapeHtml(feature.properties.level)} emission zone<br>AQI ${Math.round(feature.properties.aqi)}`);
        state.leafletLayers.push(marker);
    });

    data.public_areas.forEach((area) => {
        const areaMarker = L.circleMarker([area.lat, area.lng], {
            radius: 6,
            fillColor: "#f7f3e8",
            color: "#5f6a60",
            weight: 1,
            fillOpacity: 1
        }).addTo(state.leafletMap);
        areaMarker.bindPopup(`<strong>${escapeHtml(area.name)}</strong><br>${escapeHtml(area.type)}<br>Population ${Number(area.population).toLocaleString()}`);
        state.leafletLayers.push(areaMarker);
    });

    state.leafletMap.setView([data.selected_location.lat, data.selected_location.lng], 12);
}

function buildLeafletIcon(level) {
    return L.divIcon({
        className: "",
        html: `<div class="eco-marker ${level}"></div>`,
        iconSize: level === "selected" ? [38, 38] : [28, 28],
        iconAnchor: level === "selected" ? [19, 19] : [14, 14]
    });
}

function initMap(data) {
    mapboxgl.accessToken = MAPBOX_TOKEN;

    if (!state.map) {
        state.map = new mapboxgl.Map({
            container: "map",
            style: state.satelliteEnabled ? "mapbox://styles/mapbox/satellite-streets-v12" : "mapbox://styles/mapbox/dark-v11",
            center: [data.map_center.lng, data.map_center.lat],
            zoom: 11.5
        });

        state.map.on("load", () => {
            state.mapLoaded = true;
            renderMapLayers();
        });

        state.map.on("click", async (event) => {
            state.selectedLat = event.lngLat.lat;
            state.selectedLng = event.lngLat.lng;
            await loadDashboard();
        });
        return;
    }

    if (state.mapLoaded) renderMapLayers();
}

function renderMapLayers() {
    const data = state.dashboard;
    if (!state.map || !state.mapLoaded || !data) return;

    clearMarkers();

    upsertSource("heatmap-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: data.heatmap }
    });

    upsertSource("roads-source", {
        type: "geojson",
        data: {
            type: "FeatureCollection",
            features: data.roads.map((road) => ({
                type: "Feature",
                geometry: { type: "LineString", coordinates: road.coordinates },
                properties: { name: road.name }
            }))
        }
    });

    upsertSource("radius-source", createCircleSource(data.selected_location.lng, data.selected_location.lat, data.selected_location.radius_km));

    upsertLayer("roads-layer", {
        id: "roads-layer",
        type: "line",
        source: "roads-source",
        paint: {
            "line-color": "#7dd3fc",
            "line-width": 2,
            "line-opacity": 0.6
        }
    });

    upsertLayer("heatmap-layer", {
        id: "heatmap-layer",
        type: "heatmap",
        source: "heatmap-source",
        paint: {
            "heatmap-weight": ["get", "intensity"],
            "heatmap-intensity": 0.8,
            "heatmap-radius": 35,
            "heatmap-opacity": 0.75,
            "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0, "rgba(46, 204, 113, 0)",
                0.25, "#2ecc71",
                0.55, "#f1c40f",
                0.85, "#e74c3c"
            ]
        }
    });

    upsertLayer("radius-layer", {
        id: "radius-layer",
        type: "fill",
        source: "radius-source",
        paint: {
            "fill-color": "#38bdf8",
            "fill-opacity": 0.12
        }
    });

    upsertLayer("radius-outline-layer", {
        id: "radius-outline-layer",
        type: "line",
        source: "radius-source",
        paint: {
            "line-color": "#7dd3fc",
            "line-width": 2,
            "line-opacity": 0.8
        }
    });

    state.stationMarker = new mapboxgl.Marker({ color: "#7dd3fc" })
        .setLngLat([data.monitoring_station.lng, data.monitoring_station.lat])
        .setPopup(new mapboxgl.Popup({ offset: 18 }).setHTML("<strong>Central Monitoring Station</strong><p>Central sensor fusion hub</p>"))
        .addTo(state.map);

    data.industries.forEach((industry) => {
        const matching = data.heatmap.find((item) => item.properties.name === industry.name);
        const level = (matching?.properties.level || "Low").toLowerCase();
        const el = document.createElement("div");
        el.className = `industry-marker ${level}`;
        const marker = new mapboxgl.Marker(el)
            .setLngLat([industry.lng, industry.lat])
            .setPopup(new mapboxgl.Popup({ offset: 16 }).setHTML(`<strong>${escapeHtml(industry.name)}</strong><p>${escapeHtml(industry.sector)} sector</p><p>${level.toUpperCase()} emission zone</p>`))
            .addTo(state.map);
        state.industryMarkers.push(marker);
    });

    data.public_areas.forEach((area) => {
        const marker = new mapboxgl.Marker({ color: "#94a3b8", scale: 0.75 })
            .setLngLat([area.lng, area.lat])
            .setPopup(new mapboxgl.Popup({ offset: 14 }).setHTML(`<strong>${escapeHtml(area.name)}</strong><p>${escapeHtml(area.type)}</p><p>Population ${Number(area.population).toLocaleString()}</p>`))
            .addTo(state.map);
        state.industryMarkers.push(marker);
    });

    if (state.selectionMarker) state.selectionMarker.remove();
    state.selectionMarker = new mapboxgl.Marker({ color: "#f8fafc", scale: 1.1 })
        .setLngLat([data.selected_location.lng, data.selected_location.lat])
        .setPopup(new mapboxgl.Popup({ offset: 16 }).setHTML(`<strong>Selected zone</strong><p>Radius ${data.selected_location.radius_km} km</p>`))
        .addTo(state.map);

    state.map.flyTo({
        center: [data.selected_location.lng, data.selected_location.lat],
        essential: true,
        zoom: 11.8
    });
}

function clearMarkers() {
    state.industryMarkers.forEach((marker) => marker.remove());
    state.industryMarkers = [];
    if (state.stationMarker) state.stationMarker.remove();
}

function upsertSource(id, source) {
    if (state.map.getSource(id)) {
        state.map.getSource(id).setData(source.data);
        return;
    }
    state.map.addSource(id, source);
}

function upsertLayer(id, definition) {
    if (!state.map.getLayer(id)) {
        state.map.addLayer(definition);
    }
}

function createCircleSource(lng, lat, radiusKm) {
    const points = 64;
    const coords = [];
    const dx = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
    const dy = radiusKm / 110.574;
    for (let i = 0; i < points; i += 1) {
        const theta = (i / points) * Math.PI * 2;
        coords.push([lng + dx * Math.cos(theta), lat + dy * Math.sin(theta)]);
    }
    coords.push(coords[0]);
    return {
        type: "geojson",
        data: {
            type: "Feature",
            geometry: {
                type: "Polygon",
                coordinates: [coords]
            }
        }
    };
}

function initNetwork(networkData) {
    const container = document.getElementById("networkView");
    const data = {
        nodes: new vis.DataSet(networkData.nodes),
        edges: new vis.DataSet(networkData.edges)
    };
    const options = {
        autoResize: true,
        interaction: { hover: true },
        layout: { improvedLayout: true },
        physics: {
            enabled: true,
            stabilization: { iterations: 180 }
        },
        groups: {
            industry: { color: { background: "#e74c3c", border: "#fecaca" }, font: { color: "#fff" } },
            sensor: { color: { background: "#f1c40f", border: "#fef08a" }, font: { color: "#111827" } },
            station: { color: { background: "#2ecc71", border: "#bbf7d0" }, font: { color: "#fff" } }
        },
        edges: { color: "#7dd3fc", width: 2 },
        nodes: {
            shape: "dot",
            size: 18,
            borderWidth: 2,
            font: { color: "#e2e8f0", face: "Manrope", size: 14 }
        }
    };

    if (state.network) {
        state.network.setData(data);
        return;
    }

    state.network = new vis.Network(container, data, options);
}

async function runAiChecks(pollutants) {
    try {
        if (state.isDemoMode) {
            const predicted = getDemoPrediction(pollutants);
            const anomaly = getDemoAnomaly({ ...pollutants, aqi: state.dashboard.aqi.value });
            elements.predictedAqiValue.textContent = Math.round(predicted.predicted_aqi);
            setAnomalyBadge(anomaly.anomaly);
            return;
        }

        const [predictionRes, anomalyRes] = await Promise.all([
            fetch(`${API_BASE_URL}/predict`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(pollutants)
            }),
            fetch(`${API_BASE_URL}/anomaly`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...pollutants, aqi: state.dashboard.aqi.value })
            })
        ]);

        const prediction = await predictionRes.json();
        const anomaly = await anomalyRes.json();
        elements.predictedAqiValue.textContent = Math.round(prediction.predicted_aqi);
        setAnomalyBadge(anomaly.anomaly);
    } catch (error) {
        console.error("AI checks failed:", error);
    }
}

function startSimulation() {
    stopSimulation();
    state.simulationTimer = window.setInterval(async () => {
        try {
            const data = state.isDemoMode ? getDemoSimulationTick() : await fetchSimulationTick();
            const currentAqi = state.isDemoMode && state.liveAqiOverride ? state.liveAqiOverride.aqi : data.current.aqi;
            elements.predictedAqiValue.textContent = Math.round(data.prediction.predicted_aqi);
            elements.ecoScoreValue.textContent = data.current.eco_score;
            elements.currentAqiValue.textContent = Math.round(currentAqi);
            elements.aqiStatus.textContent = state.isDemoMode && state.liveAqiOverride
                ? state.liveAqiOverride.status
                : data.current.status;
            elements.mapAqiValue.textContent = Math.round(currentAqi);
            updateComplianceCard(currentAqi);
            renderRecommendations(data.recommendations);
            setAnomalyBadge(data.anomaly.anomaly);
            updateLiveCharts(data);

            if (state.isDemoMode && state.liveAqiOverride && state.dashboard) {
                updateAlertBanner(state.dashboard, true);
            } else if (data.anomaly.anomaly) {
                showBanner(data.anomaly.message, data.alerts[0]);
            } else {
                showBanner(data.alerts[0], data.alerts[1]);
            }
            if (state.isDemoMode) {
                renderRagPreview(getDemoRagPreview());
            }
        } catch (error) {
            console.error("Simulation update failed:", error);
        }
    }, 4000);
}

function stopSimulation() {
    if (state.simulationTimer) window.clearInterval(state.simulationTimer);
}

async function fetchSimulationTick() {
    const response = await fetch(`${API_BASE_URL}/simulate`);
    if (!response.ok) {
        throw new Error(`Simulation API failed with ${response.status}`);
    }
    return await response.json();
}

function updateLiveCharts(simulation) {
    if (state.aqiChart) {
        const labels = state.aqiChart.data.labels || [];
        const currentIndex = Math.max(0, labels.length - 2);
        const forecastIndex = Math.max(0, labels.length - 1);
        const nextTrend = new Array(labels.length).fill(null);
        const nextForecast = new Array(labels.length).fill(null);

        for (let index = 0; index < currentIndex; index += 1) {
            nextTrend[index] = state.aqiChart.data.datasets[0].data[index];
        }

        nextTrend[currentIndex] = Math.round(simulation.current.aqi);
        nextForecast[currentIndex] = Math.round(simulation.current.aqi);
        nextForecast[forecastIndex] = Math.round(simulation.prediction.predicted_aqi);

        state.aqiChart.data.datasets[0].data = nextTrend;
        state.aqiChart.data.datasets[1].data = nextForecast;
        state.aqiChart.update();
    }

    if (state.pollutantChart) {
        state.pollutantChart.data.datasets[0].data = [
            simulation.current.pollutants.co2,
            simulation.current.pollutants.so2,
            simulation.current.pollutants.no2,
            simulation.current.pollutants.pm25,
            simulation.current.pollutants.pm10
        ];
        state.pollutantChart.update();
    }
}

function setAnomalyBadge(isAnomaly) {
    if (isAnomaly) {
        elements.anomalyBadge.textContent = "Spike";
        elements.anomalyBadge.className = "stat-word";
        return;
    }
    elements.anomalyBadge.textContent = "Stable";
    elements.anomalyBadge.className = "stat-word";
}

function toggleView(view) {
    const showMap = view === "map";
    elements.mapPanel.classList.toggle("hidden", !showMap);
    elements.networkPanel.classList.toggle("hidden", showMap);
    elements.mapViewBtn.classList.toggle("active", showMap);
    elements.networkViewBtn.classList.toggle("active", !showMap);
    if (showMap && state.map) state.map.resize();
    if (showMap && state.leafletMap) state.leafletMap.invalidateSize();
    if (!showMap && state.network) state.network.fit();
}

function showBanner(primary, secondary) {
    elements.alertBanner.classList.remove("hidden");
    elements.alertBannerText.textContent = primary;
    elements.alertBannerMeta.textContent = secondary;
}

function buildForecastChartConfig({ labels, trendSeries, forecastSeries, aqiGradient, range }) {
    const chartView = state.aqiChartType || "line";
    const isBar = chartView === "bar";
    const isArea = chartView === "area";

    return {
        type: isBar ? "bar" : "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Past + Current AQI",
                    data: trendSeries,
                    borderColor: "#2f7a42",
                    backgroundColor: isBar ? "rgba(47, 122, 66, 0.82)" : aqiGradient,
                    fill: !isBar && isArea,
                    tension: isBar ? 0 : 0.38,
                    borderWidth: isBar ? 1 : 3,
                    pointRadius: isBar ? 0 : 4,
                    pointHoverRadius: isBar ? 0 : 5,
                    pointBackgroundColor: "#f8f4ea",
                    pointBorderColor: "#2f7a42",
                    pointBorderWidth: 2,
                    borderRadius: isBar ? 14 : 0
                },
                {
                    label: "Predicted AQI",
                    data: forecastSeries,
                    borderColor: "#e25822",
                    backgroundColor: isBar ? "rgba(226, 88, 34, 0.88)" : "rgba(226, 88, 34, 0.16)",
                    borderDash: isBar ? [] : [8, 6],
                    tension: isBar ? 0 : 0.22,
                    borderWidth: isBar ? 1 : 3,
                    pointRadius: isBar ? 0 : 4,
                    pointHoverRadius: isBar ? 0 : 5,
                    pointBackgroundColor: "#fff7ec",
                    pointBorderColor: "#e25822",
                    pointBorderWidth: 2,
                    fill: !isBar && isArea,
                    borderRadius: isBar ? 14 : 0
                }
            ]
        },
        options: chartOptions("AQI", range)
    };
}

function updateSummaryCards(data) {
    const effectiveAqi = state.liveAqiOverride?.aqi ?? data.aqi.value;
    const effectiveStatus = state.liveAqiOverride?.status ?? data.aqi.status;
    elements.currentAqiValue.textContent = Math.round(effectiveAqi);
    elements.aqiStatus.textContent = effectiveStatus;
    elements.mapAqiValue.textContent = Math.round(effectiveAqi);
    updateComplianceCard(effectiveAqi);
    updateAlertBanner(data, Boolean(state.liveAqiOverride));
}

function updateComplianceCard(aqi) {
    const compliance = getComplianceLabel(aqi);
    elements.globalComplianceValue.textContent = compliance;
    elements.complianceDetail.textContent = buildComplianceMessage(aqi, compliance);
}

function updateAlertBanner(data, hasLiveAqi) {
    const currentAqi = state.liveAqiOverride?.aqi ?? data.aqi.value;
    const status = state.liveAqiOverride?.status ?? data.aqi.status;
    const placeName = state.selectedPlaceName || data.selected_location?.name || "selected Mysuru area";
    const topSource = data.highest_polluter?.name || "nearby sources";
    const primary = currentAqi >= 200
        ? `${placeName}: AQI ${Math.round(currentAqi)} (${status})`
        : `${placeName}: air quality ${status.toLowerCase()} at AQI ${Math.round(currentAqi)}`;
    const secondary = hasLiveAqi
        ? `Live AQI from Open-Meteo. Closest high-risk source: ${topSource}`
        : `Monitoring nearby impact around ${topSource}`;
    showBanner(primary, secondary);
}

async function hydrateLiveEntitiesInBrowser(data) {
    if (!window.fetch || !data?.selected_location) return;
    const [liveIndustries, livePublicPlaces] = await Promise.all([
        fetchIndustriesFromOverpass(
            data.selected_location.lat,
            data.selected_location.lng,
            data.selected_location.radius_km,
            data.aqi.value
        ),
        fetchPublicPlacesFromOverpass(
            data.selected_location.lat,
            data.selected_location.lng,
            data.selected_location.radius_km
        )
    ]);

    if (liveIndustries.length) {
        data.industries = liveIndustries.map((item, index) => ({
            id: item.id || `live-${index}`,
            name: item.name,
            sector: item.sector,
            lat: item.lat,
            lng: item.lng,
            sensor_name: `${item.name} Sensor`
        }));
        data.nearby_industries = liveIndustries;
        data.ranking = liveIndustries.slice(0, 5).map((item) => ({
            name: item.name,
            aqi: item.aqi,
            compliance: item.compliance,
            status: item.pollution_level
        }));
        data.highest_polluter = data.ranking[0] || data.highest_polluter;
        data.heatmap = liveIndustries.map((item) => ({
            type: "Feature",
            geometry: {
                type: "Point",
                coordinates: [item.lng, item.lat]
            },
            properties: {
                name: item.name,
                aqi: item.aqi,
                level: item.pollution_level,
                intensity: Math.min(1, item.aqi / 300),
                estimated: true
            }
        }));
        data.industry_data_mode = "live_osm_estimated";
    }

    if (livePublicPlaces.length) {
        data.public_areas = livePublicPlaces;
        data.impact_analysis = buildAffectedSensitiveZones(livePublicPlaces);
        data.place_data_mode = "live_osm";
    }

    if (!liveIndustries.length && !livePublicPlaces.length) return;

    state.dashboard = data;
    renderNearbyIndustries(data.nearby_industries);
    renderRanking(data.ranking);
    renderImpact(data.impact_analysis);
    renderRecommendations(data.recommendations);
    elements.topPolluterValue.textContent = data.highest_polluter?.name || elements.topPolluterValue.textContent;
    updateAlertBanner(data, Boolean(state.liveAqiOverride));
    populateLocationSelect(data);
    if (state.leafletMap) {
        renderLeafletMap(data);
    }
    if (state.network) {
        initNetwork({
            nodes: buildBrowserNetworkNodes(data.industries),
            edges: buildBrowserNetworkEdges(data.industries)
        });
    }
}

async function fetchIndustriesFromOverpass(lat, lng, radiusKm, liveAqi) {
    const radiusM = Math.round(radiusKm * 1000);
    const query = `
        [out:json][timeout:12];
        (
          node(around:${radiusM},${lat},${lng})["man_made"="works"];
          way(around:${radiusM},${lat},${lng})["man_made"="works"];
          relation(around:${radiusM},${lat},${lng})["man_made"="works"];
          node(around:${radiusM},${lat},${lng})["landuse"="industrial"];
          way(around:${radiusM},${lat},${lng})["landuse"="industrial"];
          relation(around:${radiusM},${lat},${lng})["landuse"="industrial"];
          node(around:${radiusM},${lat},${lng})["industrial"];
          way(around:${radiusM},${lat},${lng})["industrial"];
          relation(around:${radiusM},${lat},${lng})["industrial"];
          node(around:${radiusM},${lat},${lng})["office"="company"];
          way(around:${radiusM},${lat},${lng})["office"="company"];
          relation(around:${radiusM},${lat},${lng})["office"="company"];
        );
        out center tags;
    `;
    const response = await fetch(`${OVERPASS_BROWSER_URL}?data=${encodeURIComponent(query)}`);
    if (!response.ok) {
        throw new Error(`Overpass failed with ${response.status}`);
    }
    const payload = await response.json();
    const seen = new Set();
    const industries = [];
    for (const element of payload.elements || []) {
        const tags = element.tags || {};
        const name = tags.name;
        if (!name || seen.has(name)) continue;
        if (!looksLikeIndustry(tags, name)) continue;
        const elementLat = element.lat ?? element.center?.lat;
        const elementLng = element.lon ?? element.center?.lon;
        if (elementLat == null || elementLng == null) continue;
        seen.add(name);
        const distance = haversineKmBrowser(lat, lng, elementLat, elementLng);
        const estimatedAqi = estimateBrowserIndustryRisk(liveAqi, distance, tags);
        industries.push({
            id: `osm-${element.type}-${element.id}`,
            name,
            lat: elementLat,
            lng: elementLng,
            distance_km: Math.round(distance * 100) / 100,
            aqi: estimatedAqi,
            pollution_level: estimatedAqi >= 200 ? "High" : estimatedAqi >= 120 ? "Moderate" : "Low",
            compliance: estimatedAqi >= 200 ? "Violation" : estimatedAqi >= 130 ? "Warning" : "Compliant",
            sector: tags.industrial || tags.man_made || tags.landuse || "industrial",
            estimated: true
        });
    }
    industries.sort((a, b) => b.aqi - a.aqi);
    return industries.slice(0, 10);
}

async function fetchPublicPlacesFromOverpass(lat, lng, radiusKm) {
    const radiusM = Math.round(radiusKm * 1000);
    const query = `
        [out:json][timeout:12];
        (
          node(around:${radiusM},${lat},${lng})["amenity"~"hospital|clinic|college|school|university|marketplace|bus_station|government"];
          way(around:${radiusM},${lat},${lng})["amenity"~"hospital|clinic|college|school|university|marketplace|bus_station|government"];
          relation(around:${radiusM},${lat},${lng})["amenity"~"hospital|clinic|college|school|university|marketplace|bus_station|government"];
          node(around:${radiusM},${lat},${lng})["leisure"="park"];
          way(around:${radiusM},${lat},${lng})["leisure"="park"];
          relation(around:${radiusM},${lat},${lng})["leisure"="park"];
          node(around:${radiusM},${lat},${lng})["office"="government"];
          way(around:${radiusM},${lat},${lng})["office"="government"];
          relation(around:${radiusM},${lat},${lng})["office"="government"];
          node(around:${radiusM},${lat},${lng})["railway"="station"];
          way(around:${radiusM},${lat},${lng})["railway"="station"];
          relation(around:${radiusM},${lat},${lng})["railway"="station"];
        );
        out center tags;
    `;
    const response = await fetch(`${OVERPASS_BROWSER_URL}?data=${encodeURIComponent(query)}`);
    if (!response.ok) {
        throw new Error(`Overpass failed with ${response.status}`);
    }
    const payload = await response.json();
    const seen = new Set();
    const places = [];
    for (const element of payload.elements || []) {
        const tags = element.tags || {};
        const name = tags.name;
        if (!name || seen.has(name)) continue;
        const elementLat = element.lat ?? element.center?.lat;
        const elementLng = element.lon ?? element.center?.lon;
        if (elementLat == null || elementLng == null) continue;
        seen.add(name);
        const type = derivePublicPlaceType(tags);
        const distance = haversineKmBrowser(lat, lng, elementLat, elementLng);
        places.push({
            name,
            type,
            lat: elementLat,
            lng: elementLng,
            distance_km: Math.round(distance * 100) / 100,
            population: estimatePopulation(type)
        });
    }
    places.sort((a, b) => a.distance_km - b.distance_km);
    return places.slice(0, 18);
}

function estimateBrowserIndustryRisk(liveAqi, distanceKm, tags) {
    const nameBlob = Object.values(tags || {}).join(" ").toLowerCase();
    let sectorWeight = 1;
    if (/(chemical|paint|tyre|steel|cement|power|energy|factory)/.test(nameBlob)) {
        sectorWeight = 1.18;
    } else if (/(food|textile|silk|packaging)/.test(nameBlob)) {
        sectorWeight = 0.9;
    }
    const distanceWeight = Math.max(0.35, 1.4 - distanceKm / 10);
    return Math.round(liveAqi * sectorWeight * distanceWeight);
}

function looksLikeIndustry(tags, name) {
    const blob = `${name} ${Object.values(tags || {}).join(" ")}`.toLowerCase();
    if (/(school|college|university|hospital|clinic|hotel|restaurant|apartment|temple|church|mosque|park|playground|mall|market|station|office)/.test(blob)) {
        return false;
    }
    return /(industrial|factory|plant|works|mill|manufacturing|cement|chemical|steel|tyre|pharma|packaging|textile|energy|power|food|brewery|refinery|company)/.test(blob);
}

function derivePublicPlaceType(tags) {
    if (tags.railway === "station" || tags.amenity === "bus_station") return "Transport";
    if (tags.amenity === "hospital" || tags.amenity === "clinic") return "Healthcare";
    if (tags.amenity === "college" || tags.amenity === "school" || tags.amenity === "university") return "Education";
    if (tags.amenity === "marketplace") return "Commercial";
    if (tags.leisure === "park") return "Recreation";
    if (tags.office === "government" || tags.amenity === "government") return "Civic";
    return "Public Area";
}

function estimatePopulation(type) {
    const defaults = {
        Residential: 12000,
        Education: 2800,
        Healthcare: 2200,
        Commercial: 5000,
        Recreation: 1600,
        Civic: 3000,
        Transport: 7000,
        "Public Area": 2500
    };
    return defaults[type] || 2500;
}

function buildAffectedSensitiveZones(places) {
    const priority = {
        Healthcare: 1,
        Education: 2,
        Residential: 3,
        Transport: 4,
        Commercial: 5,
        Recreation: 6,
        Civic: 7,
        "Public Area": 8
    };
    return places
        .map((place) => ({
            name: place.name,
            type: place.type,
            distance_km: place.distance_km,
            population: place.population || estimatePopulation(place.type)
        }))
        .sort((a, b) => {
            const priorityDiff = (priority[a.type] || 99) - (priority[b.type] || 99);
            return priorityDiff || a.distance_km - b.distance_km;
        })
        .slice(0, 8);
}

function buildLocalitySensitiveFallback(localityName, fallbackAreas = []) {
    const cleanLocality = String(localityName || "Mysuru")
        .replace(/\s*\([^)]*\)/g, "")
        .split(",")[0]
        .trim() || "Mysuru";
    const templates = [
        { suffix: "Government Hospital", type: "Healthcare", distance: 1.8, population: 2200 },
        { suffix: "Primary Health Centre", type: "Healthcare", distance: 2.7, population: 1200 },
        { suffix: "Government High School", type: "Education", distance: 2.2, population: 1800 },
        { suffix: "PU College", type: "Education", distance: 3.4, population: 2600 },
        { suffix: "Residential Layout", type: "Residential", distance: 2.9, population: 9000 },
        { suffix: "Public Park", type: "Recreation", distance: 4.1, population: 1400 }
    ];
    const generated = templates.map((item) => ({
        name: `${cleanLocality} ${item.suffix}`,
        type: item.type,
        distance_km: item.distance,
        population: item.population
    }));
    const specificFallbacks = fallbackAreas
        .filter((area) => !/^(home|houses|park|school|college|hospital|residential area|playground)$/i.test(area.name))
        .map((area) => ({
            name: area.name,
            type: area.type,
            distance_km: area.distance_km,
            population: area.population
        }));
    return buildAffectedSensitiveZones([...specificFallbacks, ...generated]);
}

function zoneIcon(type) {
    const normalized = String(type || "").toLowerCase();
    if (normalized.includes("health")) return "H";
    if (normalized.includes("education")) return "E";
    if (normalized.includes("residential")) return "R";
    if (normalized.includes("transport")) return "T";
    if (normalized.includes("commercial")) return "C";
    return "P";
}

function sensitiveRiskLabel(distanceKm) {
    if (distanceKm <= 2) return "Critical";
    if (distanceKm <= 5) return "At Risk";
    return "Monitor";
}

function sensitiveRiskClass(distanceKm) {
    if (distanceKm <= 2) return "risk-critical";
    if (distanceKm <= 5) return "risk-warning";
    return "risk-monitor";
}

function haversineKmBrowser(lat1, lon1, lat2, lon2) {
    const radius = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) *
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) ** 2;
    return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildBrowserNetworkNodes(industries) {
    const nodes = [{
        id: "station",
        label: "Central Monitoring Station",
        group: "station",
        title: "Central Monitoring Station"
    }];
    industries.forEach((industry, index) => {
        const sensorId = `sensor-${index}`;
        nodes.push({
            id: industry.id,
            label: industry.name,
            group: "industry",
            title: industry.sector
        });
        nodes.push({
            id: sensorId,
            label: `${industry.name} Sensor`,
            group: "sensor",
            title: "Emission Sensor Node"
        });
    });
    return nodes;
}

function buildBrowserNetworkEdges(industries) {
    const edges = [];
    industries.forEach((industry, index) => {
        const sensorId = `sensor-${index}`;
        edges.push({ from: industry.id, to: sensorId });
        edges.push({ from: sensorId, to: "station" });
    });
    return edges;
}

function onPlaceSearchInput(event) {
    const query = event.target.value.trim();
    if (state.placeSearchTimer) {
        window.clearTimeout(state.placeSearchTimer);
    }

    if (!query) {
        elements.placeSearchResults.innerHTML = "";
        return;
    }

    state.placeSearchTimer = window.setTimeout(async () => {
        await searchPlaces(query);
    }, 250);
}

async function searchPlaces(query) {
    if (!shouldUseRemoteApi()) {
        try {
            const places = await fetchPlacesInBrowser(query);
            renderPlaceSearchResults(places);
        } catch (error) {
            console.error("Browser place search failed:", error);
            elements.placeSearchResults.innerHTML = `<div class="source-card">Could not fetch Mysuru places right now.</div>`;
        }
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/places?query=${encodeURIComponent(query)}&city=${encodeURIComponent("Mysore, Karnataka, India")}`);
        if (!response.ok) throw new Error(`Place search failed with ${response.status}`);
        const payload = await response.json();
        renderPlaceSearchResults(payload.places || []);
    } catch (error) {
        console.error("Place search failed:", error);
        elements.placeSearchResults.innerHTML = `<div class="source-card">Could not fetch live Mysore places right now.</div>`;
    }
}

async function fetchPlacesInBrowser(query) {
    const response = await fetch(`${NOMINATIM_BROWSER_URL}${encodeURIComponent(`${query}, Mysuru, Karnataka, India`)}`, {
        headers: {
            Accept: "application/json"
        }
    });
    if (!response.ok) {
        throw new Error(`Nominatim failed with ${response.status}`);
    }
    const payload = await response.json();
    return (payload || []).map((place) => ({
        name: place.name || place.display_name.split(",")[0],
        display_name: place.display_name,
        lat: Number(place.lat),
        lng: Number(place.lon),
        type: place.type || "place"
    }));
}

async function refreshLiveAqiInBrowser(data) {
    if (!window.fetch || !data?.selected_location) return;
    const liveAqi = await fetchLiveAqiFromOpenMeteo(data.selected_location.lat, data.selected_location.lng);
    if (!Number.isFinite(liveAqi)) return;
    state.liveAqiOverride = {
        aqi: liveAqi,
        status: getAqiStatus(liveAqi)
    };
    applyLiveAqiToDashboard(data, liveAqi);
    if (state.dashboard) {
        applyLiveAqiToDashboard(state.dashboard, liveAqi);
    }
    updateSummaryCards(data);
    renderRecommendations(data.recommendations);
}

async function fetchLiveAqiFromOpenMeteo(lat, lng) {
    const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lng),
        current: "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone",
        timezone: "auto"
    });
    const response = await fetch(`${OPEN_METEO_AIR_URL}?${params.toString()}`);
    if (!response.ok) {
        throw new Error(`Open-Meteo AQI failed with ${response.status}`);
    }
    const payload = await response.json();
    return computeIndianAqiFromOpenMeteo(payload.current || {});
}

function renderPlaceSearchResults(places) {
    if (!places.length) {
        elements.placeSearchResults.innerHTML = `<div class="source-card">No Mysore locality match found.</div>`;
        return;
    }

    elements.placeSearchResults.innerHTML = places
        .map((place, index) => `
            <button class="search-result-btn" type="button" data-index="${index}">
                <strong>${escapeHtml(place.name)}</strong>
                <span>${escapeHtml(place.display_name)}</span>
            </button>
        `)
        .join("");

    const buttons = elements.placeSearchResults.querySelectorAll(".search-result-btn");
    buttons.forEach((button, index) => {
        button.addEventListener("click", async () => {
            const place = places[index];
            state.selectedLat = place.lat;
            state.selectedLng = place.lng;
            state.selectedPlaceName = place.name;
            elements.placeSearchInput.value = place.name;
            elements.placeSearchResults.innerHTML = "";
            await loadDashboard();
        });
    });
}

async function askRagQuestion() {
    const question = elements.ragQuestion.value.trim();
    if (!question) {
        elements.ragAnswer.textContent = "Ask about compliance, mitigation, anomalies, or health impact for the selected location.";
        return;
    }

    const focusIndustry = state.dashboard?.highest_polluter?.name || "JK Tyre Mysuru Plant";
    const aqi = state.dashboard?.aqi?.value || state.dashboard?.current?.aqi || 0;

    try {
        let result;
        if (state.isDemoMode) {
            result = getDemoRagResponse(question, focusIndustry, aqi);
        } else {
            const response = await fetch(`${API_BASE_URL}/rag-query`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ question, industry: focusIndustry, aqi })
            });
            if (!response.ok) throw new Error(`RAG API failed with ${response.status}`);
            result = await response.json();
        }

        elements.ragAnswer.textContent = result.answer;
        renderRagSources(result.citations);
    } catch (error) {
        console.error("RAG query failed:", error);
        elements.ragAnswer.textContent = "RAG response could not be generated right now.";
    }
}

function renderRagSources(sources) {
    elements.ragSources.innerHTML = (sources || [])
        .map((source) => `
            <div class="source-card">
                <strong>${escapeHtml(source.title)}</strong>
                <p class="text-sm text-slate-500">${escapeHtml(source.category)} | ${escapeHtml(source.industry)}</p>
                <p class="mt-2 text-sm text-slate-600">${escapeHtml(source.excerpt)}</p>
            </div>
        `)
        .join("");
}

function renderRagPreview(items) {
    if (!elements.ragPreviewList) return;
    elements.ragPreviewList.innerHTML = (items || [])
        .map((item) => `
            <div class="source-card">
                <strong>${escapeHtml(item.title)}</strong>
                <p class="text-sm text-slate-600">${escapeHtml(item.content)}</p>
            </div>
        `)
        .join("");
}

function shouldUseRemoteApi() {
    return Boolean(API_BASE_URL) && !API_BASE_URL.includes("YOUR-RENDER-BACKEND");
}

function getDemoDashboard() {
    const demo = JSON.parse(JSON.stringify(window.ECOWATCH_DEMO));
    demo.selected_location.radius_km = state.radius;
    if (state.selectedLat !== null && state.selectedLng !== null) {
        demo.selected_location.lat = state.selectedLat;
        demo.selected_location.lng = state.selectedLng;
    }
    if (state.selectedPlaceName) {
        demo.selected_location.name = state.selectedPlaceName;
    }
    demo.map_center = {
        lat: demo.selected_location.lat,
        lng: demo.selected_location.lng
    };
    recomputeDemoGeoData(demo);
    return demo;
}

function recomputeDemoGeoData(demo) {
    const selectedLat = demo.selected_location.lat;
    const selectedLng = demo.selected_location.lng;
    const radiusKm = demo.selected_location.radius_km;
    const heatByName = new Map((demo.heatmap || []).map((feature) => [feature.properties?.name, feature]));

    const industriesWithDistance = (demo.industries || [])
        .map((industry) => ({
            ...industry,
            distance_km: roundKm(haversineKmBrowser(selectedLat, selectedLng, industry.lat, industry.lng))
        }))
        .filter((industry) => industry.distance_km <= radiusKm)
        .sort((a, b) => a.distance_km - b.distance_km);

    const publicAreasWithDistance = (demo.public_areas || [])
        .map((area) => ({
            ...area,
            distance_km: roundKm(haversineKmBrowser(selectedLat, selectedLng, area.lat, area.lng))
        }))
        .filter((area) => area.distance_km <= radiusKm)
        .sort((a, b) => a.distance_km - b.distance_km);

    demo.industries = industriesWithDistance;
    demo.public_areas = publicAreasWithDistance;
    demo.heatmap = industriesWithDistance.map((industry) => {
        const baseFeature = heatByName.get(industry.name);
        const estimatedAqi = baseFeature?.properties?.aqi ?? estimateBrowserIndustryRisk(demo.aqi.value, industry.distance_km, { name: industry.name, industrial: industry.sector });
        const level = estimatedAqi >= 200 ? "High" : estimatedAqi >= 120 ? "Moderate" : "Low";
        return {
            type: "Feature",
            geometry: {
                type: "Point",
                coordinates: [industry.lng, industry.lat]
            },
            properties: {
                name: industry.name,
                aqi: estimatedAqi,
                level,
                intensity: Math.min(1, estimatedAqi / 300)
            }
        };
    });

    demo.nearby_industries = industriesWithDistance.map((industry) => {
        const feature = demo.heatmap.find((item) => item.properties.name === industry.name);
        const aqi = feature?.properties?.aqi ?? demo.aqi.value;
        return {
            name: industry.name,
            distance_km: industry.distance_km,
            aqi,
            pollution_level: aqi >= 200 ? "High" : aqi >= 120 ? "Moderate" : "Low",
            compliance: aqi >= 200 ? "Violation" : aqi >= 130 ? "Warning" : "Compliant"
        };
    }).sort((a, b) => b.aqi - a.aqi);

    demo.ranking = demo.nearby_industries.slice(0, 5).map((item) => ({
        name: item.name,
        aqi: item.aqi,
        compliance: item.compliance,
        status: item.pollution_level
    }));
    demo.compliance = demo.nearby_industries.map((item) => ({
        name: item.name,
        status: item.compliance,
        aqi: item.aqi
    }));
    demo.highest_polluter = demo.ranking[0] || { name: "No nearby industry detected", aqi: demo.aqi.value, compliance: "Compliant", status: "Low" };
    demo.alerts = demo.ranking.length
        ? [`High pollution near ${demo.highest_polluter.name}`, "Nearby map entities filtered to the selected Mysuru radius"]
        : ["No mapped industries inside the selected radius", "Try a larger radius or another Mysuru area"];
    demo.impact_analysis = buildLocalitySensitiveFallback(
        state.selectedPlaceName || demo.selected_location.name || "Mysuru",
        publicAreasWithDistance
    );
    const sourceAqi = demo.highest_polluter?.aqi || demo.aqi.value;
    demo.pollution_spread = [
        { distance_km: 0, impact_percent: 100, estimated_aqi: sourceAqi },
        { distance_km: 2, impact_percent: 70, estimated_aqi: roundKm(sourceAqi * 0.7) },
        { distance_km: 5, impact_percent: 40, estimated_aqi: roundKm(sourceAqi * 0.4) },
        { distance_km: 10, impact_percent: 10, estimated_aqi: roundKm(sourceAqi * 0.1) }
    ];
    demo.network = {
        nodes: buildBrowserNetworkNodes(demo.industries),
        edges: buildBrowserNetworkEdges(demo.industries)
    };
}

function roundKm(value) {
    return Math.round(value * 100) / 100;
}

function getAqiStatus(aqi) {
    if (aqi <= 50) return "Good";
    if (aqi <= 100) return "Satisfactory";
    if (aqi <= 200) return "Moderate";
    if (aqi <= 300) return "Poor";
    if (aqi <= 400) return "Very Poor";
    return "Severe";
}

function getComplianceLabel(aqi) {
    if (aqi >= 200) return "Violation";
    if (aqi >= 130) return "Warning";
    return "Compliant";
}

function buildComplianceMessage(aqi, compliance) {
    if (compliance === "Violation") {
        return `AQI ${Math.round(aqi)} is above the 200 limit and needs immediate mitigation and public-risk review.`;
    }
    if (compliance === "Warning") {
        return `AQI ${Math.round(aqi)} is in the 130-199 warning band. Increase controls and monitor nearby sensitive zones.`;
    }
    return `AQI ${Math.round(aqi)} is below 130 and currently within the compliant monitoring band.`;
}

function computeIndianAqiFromOpenMeteo(current) {
    const pollutants = [
        calculateIndianAqiSubIndex(current.pm2_5, [
            [0, 30, 0, 50],
            [31, 60, 51, 100],
            [61, 90, 101, 200],
            [91, 120, 201, 300],
            [121, 250, 301, 400],
            [251, 500, 401, 500]
        ]),
        calculateIndianAqiSubIndex(current.pm10, [
            [0, 50, 0, 50],
            [51, 100, 51, 100],
            [101, 250, 101, 200],
            [251, 350, 201, 300],
            [351, 430, 301, 400],
            [431, 600, 401, 500]
        ]),
        calculateIndianAqiSubIndex(current.nitrogen_dioxide, [
            [0, 40, 0, 50],
            [41, 80, 51, 100],
            [81, 180, 101, 200],
            [181, 280, 201, 300],
            [281, 400, 301, 400],
            [401, 800, 401, 500]
        ]),
        calculateIndianAqiSubIndex(current.sulphur_dioxide, [
            [0, 40, 0, 50],
            [41, 80, 51, 100],
            [81, 380, 101, 200],
            [381, 800, 201, 300],
            [801, 1600, 301, 400],
            [1601, 2000, 401, 500]
        ]),
        calculateIndianAqiSubIndex((current.carbon_monoxide || 0) / 1000, [
            [0, 1, 0, 50],
            [1.1, 2, 51, 100],
            [2.1, 10, 101, 200],
            [10.1, 17, 201, 300],
            [17.1, 34, 301, 400],
            [34.1, 50, 401, 500]
        ]),
        calculateIndianAqiSubIndex(current.ozone, [
            [0, 50, 0, 50],
            [51, 100, 51, 100],
            [101, 168, 101, 200],
            [169, 208, 201, 300],
            [209, 748, 301, 400],
            [749, 1000, 401, 500]
        ])
    ].filter(Number.isFinite);

    if (!pollutants.length) return null;
    return Math.round(Math.max(...pollutants));
}

function calculateIndianAqiSubIndex(value, breakpoints) {
    if (!Number.isFinite(value)) return null;
    for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
        if (value >= cLow && value <= cHigh) {
            return ((iHigh - iLow) / (cHigh - cLow)) * (value - cLow) + iLow;
        }
    }
    const last = breakpoints[breakpoints.length - 1];
    if (value > last[1]) {
        return last[3];
    }
    return null;
}

function applyLiveAqiToDashboard(data, liveAqi) {
    if (!data?.aqi) return;
    const nextPollutants = buildPollutantsForAqi(liveAqi, data.pollutants || {});
    const nextPrediction = getDemoPrediction(nextPollutants);
    data.aqi.value = liveAqi;
    data.aqi.status = getAqiStatus(liveAqi);
    data.aqi.eco_score = Math.max(0, Math.min(100, Math.round(100 - liveAqi / 3)));
    data.aqi.predicted = Math.max(liveAqi, nextPrediction.predicted_aqi);
    data.pollutants = nextPollutants;

    if (Array.isArray(data.history) && data.history.length) {
        const historyLength = data.history.length;
        data.history = data.history.map((entry, index) => {
            const offset = historyLength - index - 1;
            const historicalAqi = Math.max(0, Math.round(liveAqi - offset * 2));
            return {
                ...entry,
                aqi: historicalAqi
            };
        });
    }
}

function buildPollutantsForAqi(aqi, existing) {
    const base = Math.max(25, aqi);
    return {
        timestamp: new Date().toISOString(),
        aqi: round2(base),
        co2: round2(clamp((existing.co2 || 0) * 0.25 + base * 0.68, 40, 240)),
        so2: round2(clamp((existing.so2 || 0) * 0.2 + base * 0.16, 6, 92)),
        no2: round2(clamp((existing.no2 || 0) * 0.25 + base * 0.12, 8, 68)),
        pm25: round2(clamp((existing.pm25 || 0) * 0.2 + base * 0.34, 10, 118)),
        pm10: round2(clamp((existing.pm10 || 0) * 0.22 + base * 0.52, 20, 164))
    };
}

function getDemoRagPreview() {
    return (window.ECOWATCH_DEMO_RAG || []).slice(0, 3);
}

function getDemoRagResponse(question, industry, aqi) {
    const docs = (window.ECOWATCH_DEMO_RAG || [])
        .filter((doc) => doc.industry === "all" || doc.industry === industry)
        .slice(0, 3);
    let answer = `For ${industry}, the grounded guidance suggests focused mitigation. `;
    if (aqi >= 200) {
        answer += "AQI is already in the violation range, so reduce production, review filters, and prepare sensitive-zone alerts. ";
    } else if (aqi >= 130) {
        answer += "AQI is in the warning range, so tighten monitoring and start preventive corrective action. ";
    } else {
        answer += "AQI is currently below the warning threshold, so continue preventive maintenance and routine observation. ";
    }
    answer += docs.map((doc) => doc.content).join(" ");
    return {
        answer,
        citations: docs.map((doc) => ({
            title: doc.title,
            category: doc.category,
            industry: doc.industry,
            excerpt: doc.content
        }))
    };
}

function getDemoPrediction(payload) {
    const predicted = Math.round((payload.co2 * 0.42 + payload.pm25 * 0.9 + payload.pm10 * 0.35 + payload.so2 * 0.4 + payload.no2 * 0.3) / 1.25);
    return {
        predicted_aqi: predicted,
        status: predicted >= 250 ? "Severe" : predicted >= 180 ? "High" : predicted >= 100 ? "Moderate" : "Low"
    };
}

function getDemoAnomaly(payload) {
    const anomaly = payload.aqi > 245 || payload.pm25 > 96 || payload.so2 > 80;
    return {
        anomaly,
        message: anomaly ? "Unusual emission spike detected" : "Emission pattern within expected range"
    };
}

function getDemoSimulationTick() {
    const source = state.dashboard || getDemoDashboard();
    const baseAqi = state.liveAqiOverride?.aqi ?? source.aqi.value;
    const nextAqi = state.liveAqiOverride
        ? clamp(baseAqi + randomBetween(-4, 4), Math.max(0, baseAqi - 10), baseAqi + 10)
        : clamp(source.aqi.value + randomBetween(-9, 14) + (Math.random() < 0.15 ? randomBetween(28, 52) : 0), 88, 286);
    const pollutantBase = buildPollutantsForAqi(nextAqi, source.pollutants || {});
    const pollutants = state.liveAqiOverride
        ? {
            ...pollutantBase,
            co2: round2(clamp(pollutantBase.co2 + randomBetween(-6, 6), 40, 240)),
            so2: round2(clamp(pollutantBase.so2 + randomBetween(-2, 3), 6, 92)),
            no2: round2(clamp(pollutantBase.no2 + randomBetween(-2, 2), 8, 68)),
            pm25: round2(clamp(pollutantBase.pm25 + randomBetween(-3, 4), 10, 118)),
            pm10: round2(clamp(pollutantBase.pm10 + randomBetween(-4, 5), 20, 164))
        }
        : {
            timestamp: new Date().toISOString(),
            aqi: round2(nextAqi),
            co2: round2(clamp(source.pollutants.co2 + randomBetween(-8, 14), 110, 240)),
            so2: round2(clamp(source.pollutants.so2 + randomBetween(-4, 8), 28, 92)),
            no2: round2(clamp(source.pollutants.no2 + randomBetween(-3, 5), 20, 68)),
            pm25: round2(clamp(source.pollutants.pm25 + randomBetween(-6, 10), 42, 118)),
            pm10: round2(clamp(source.pollutants.pm10 + randomBetween(-7, 12), 78, 164))
        };
    const prediction = getDemoPrediction(pollutants);
    const anomaly = getDemoAnomaly(pollutants);
    source.aqi.value = pollutants.aqi;
    source.aqi.status = state.liveAqiOverride ? getAqiStatus(pollutants.aqi) : prediction.status;
    source.aqi.eco_score = Math.max(0, Math.min(100, Math.round(100 - pollutants.aqi / 3)));
    source.aqi.predicted = state.liveAqiOverride ? Math.max(pollutants.aqi, prediction.predicted_aqi) : prediction.predicted_aqi;
    source.pollutants = pollutants;
    state.dashboard = source;
    return {
        current: {
            aqi: pollutants.aqi,
            status: source.aqi.status,
            eco_score: source.aqi.eco_score,
            pollutants
        },
        prediction,
        anomaly,
        alerts: anomaly.anomaly
            ? [`${state.selectedPlaceName || "Selected area"} AQI spike under investigation`, `Closest source: ${source.highest_polluter?.name || "nearby industries"}`]
            : ["High pollution near JK Tyre Mysuru Plant", "Real-time demo simulation active"],
        recommendations: pollutants.aqi >= 220
            ? [
                "Reduce production during peak emission windows.",
                "Install or service scrubbers and particulate filters.",
                "Issue public alerts for nearby schools, hospitals, and houses."
            ]
            : pollutants.aqi >= 130 ? [
                "Maintain stack monitoring and optimize scrubber runtime.",
                "Shift heavy operations outside high AQI windows."
            ] : [
                "Continue routine monitoring and keep preventive controls active.",
                "Review sensitive-zone exposure if the next forecast starts trending upward."
            ]
    };
}

function randomBetween(min, max) {
    return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

function severityClass(level) {
    if (typeof level === "string") {
        const l = level.toLowerCase();
        if (l === "high") return "severity-high";
        if (l === "moderate") return "severity-moderate";
        if (l === "low") return "severity-low";
    }
    if (typeof level === "number") {
        if (level >= 200) return "severity-high";
        if (level >= 100) return "severity-moderate";
        return "severity-low";
    }
    return "severity-low";
}

})();

function complianceClass(status) {
    if (status === "Violation") return "severity-high";
    if (status === "Warning") return "severity-moderate";
    return "severity-low";
}

function statusText(status) {
    if (status === "Violation") return "❌ Violation";
    if (status === "Warning") return "⚠ Warning";
    return "✅ Compliant";
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
