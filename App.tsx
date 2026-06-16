import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { 
  Compass, 
  MapPin, 
  BookOpen, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  ArrowLeft, 
  MessageSquare, 
  Filter, 
  Search, 
  Sparkles, 
  Clock, 
  Award,
  BookMarked,
  Info,
  ChevronRight,
  Map as MapIcon,
  BookOpenText,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PHASES as INITIAL_PHASES, EVENTS as INITIAL_EVENTS, FULL_ROUTE_COORDS } from "./data";
import { Phase, HistoricalEvent } from "./types";

export default function App() {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const routePolyline = useRef<L.Polyline | null>(null);
  const glowPolyline = useRef<L.Polyline | null>(null);
  const markersRef = useRef<L.Marker[]>([]);

  // States of editable texts
  const [phases, setPhases] = useState<Phase[]>(() => {
    const saved = localStorage.getItem("hussain_journey_phases_v2");
    return saved ? JSON.parse(saved) : INITIAL_PHASES;
  });
  const [events, setEvents] = useState<HistoricalEvent[]>(() => {
    const saved = localStorage.getItem("hussain_journey_events_v2");
    return saved ? JSON.parse(saved) : INITIAL_EVENTS;
  });

  // States
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [mapStyle, setMapStyle] = useState<"dark" | "parchment" | "royal">("dark");
  const [zoomMultiplier, setZoomMultiplier] = useState<boolean>(true);
  const [showSpiritualReflection, setShowSpiritualReflection] = useState(false);
  const [isAmbianceActive, setIsAmbianceActive] = useState(false);

  // Editor states
  const [isEditingPhase, setIsEditingPhase] = useState(false);
  const [editPhaseData, setEditPhaseData] = useState<Phase | null>(null);
  const [isQuickEditing, setIsQuickEditing] = useState(false);
  const [quickEditEventData, setQuickEditEventData] = useState<HistoricalEvent | null>(null);

  const handleSavePhase = (updatedPhase: Phase) => {
    const newPhases = phases.map(p => p.id === updatedPhase.id ? updatedPhase : p);
    setPhases(newPhases);
    localStorage.setItem("hussain_journey_phases_v2", JSON.stringify(newPhases));
  };

  const handleSaveEvent = (updatedEvent: HistoricalEvent) => {
    const newEvents = events.map(e => e.id === updatedEvent.id ? updatedEvent : e);
    setEvents(newEvents);
    localStorage.setItem("hussain_journey_events_v2", JSON.stringify(newEvents));
    // Reset selection briefly or force update
    if (selectedEventId === updatedEvent.id) {
      setSelectedEventId(null);
      setTimeout(() => setSelectedEventId(updatedEvent.id), 20);
    }
  };

  const handleResetToDefaults = () => {
    setPhases(INITIAL_PHASES);
    setEvents(INITIAL_EVENTS);
    localStorage.removeItem("hussain_journey_phases_v2");
    localStorage.removeItem("hussain_journey_events_v2");
    setIsQuickEditing(false);
    setIsEditingPhase(false);
    setSelectedEventId(null);
  };

  const handleStartQuickEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeEvent) {
      setQuickEditEventData({ ...activeEvent });
      setIsQuickEditing(true);
    }
  };

  useEffect(() => {
    setIsQuickEditing(false);
    setQuickEditEventData(null);
  }, [selectedEventId]);

  // Active Phase and Event helper variables
  const activePhase = phases.find(p => p.id === selectedPhaseId) || null;
  const activeEvent = events.find(e => e.id === selectedEventId) || null;

  // Filter events based on active phase, search, and tag
  const filteredEvents = events.filter(event => {
    if (selectedPhaseId && event.phaseId !== selectedPhaseId) return false;
    const matchesSearch = 
      event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.arabicTitle.includes(searchQuery) ||
      event.description.includes(searchQuery);
    const matchesTag = tagFilter === "all" || event.tag === tagFilter;
    return matchesSearch && matchesTag;
  });

  // Unique tags list for filter buttons
  const availableTags = ["all", "موقف", "خطبة", "وداع", "نزول", "معركة"];

  // 1. Map Initialization
  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;

    // Initialize Leaflet Map
    const map = L.map(mapRef.current, {
      zoomControl: false,
      attributionControl: false,
      maxZoom: 20,
      minZoom: 4,
    });

    leafletMap.current = map;

    // Default tile layer
    L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxNativeZoom: 19,
      maxZoom: 21,
    }).addTo(map);

    // Initial View of overall Saudi Arabia / Iraq region
    map.setView([27.0, 41.5], 6);

    // Focus on overall route bounds
    const bounds = L.latLngBounds(FULL_ROUTE_COORDS);
    map.fitBounds(bounds, { padding: [60, 60] });

    return () => {
      if (leafletMap.current) {
        leafletMap.current.remove();
        leafletMap.current = null;
      }
    };
  }, []);

  // 2. Redraw Route & Markers whenever selection states change or editing updates
  useEffect(() => {
    const map = leafletMap.current;
    if (!map) return;

    // Clear existing dynamic markers
    markersRef.current.forEach(m => map.removeLayer(m));
    markersRef.current = [];

    // Clear previous polylines
    if (routePolyline.current) map.removeLayer(routePolyline.current);
    if (glowPolyline.current) map.removeLayer(glowPolyline.current);

    // Calculate dynamic coordinates for drawing line
    let pointsToDraw: [number, number][] = FULL_ROUTE_COORDS;

    // If a phase/city is selected, we can focus the path on that city's local points
    if (selectedPhaseId) {
      const phaseEvents = events.filter(e => e.phaseId === selectedPhaseId);
      if (phaseEvents.length > 0) {
        // Draw path connecting local subevents
        pointsToDraw = phaseEvents.map(e => e.coordinates);
      }
    }

    // Draw main route path
    routePolyline.current = L.polyline(pointsToDraw, {
      color: "#c9a84c",
      weight: selectedPhaseId ? 4 : 2.5,
      opacity: 0.85,
      dashArray: selectedPhaseId ? "none" : "8, 6",
      lineJoin: "round",
    }).addTo(map);

    // Add extra golden glow shadow polyline
    glowPolyline.current = L.polyline(pointsToDraw, {
      color: "#e8c97a",
      weight: selectedPhaseId ? 8 : 5,
      opacity: 0.3,
      lineCap: "round",
    }).addTo(map);

    // DRAW MARKERS:
    // Case A: No phase is selected - SHOW ONLY the 4 major cities!
    if (!selectedPhaseId) {
      phases.forEach(phase => {
        const customIcon = L.divIcon({
          className: "custom-div-icon",
          html: `
            <div class="relative flex flex-col items-center justify-center">
              <!-- Breath element -->
              <div class="absolute -inset-3 rounded-full bg-[#c9a84c]/20 animate-ping duration-1000"></div>
              <div class="w-14 h-14 rounded-full border-2 border-[#c9a84c] bg-[#10141d] flex items-center justify-center text-3xl shadow-2xl ring-4 ring-[#c9a84c]/30 hover:scale-115 transition-all duration-300">
                ${phase.icon}
              </div>
              <div class="mt-2 bg-[#121620]/95 border border-[#c9a84c]/50 text-[#f4eedb] rounded-lg px-2.5 py-1 text-xs font-bold whitespace-nowrap shadow-xl font-sans text-center">
                <div class="text-[10px] text-[#c9a84c] opacity-85">مرحلة رئيسية</div>
                <div class="font-bold text-[#c9a84c]">${phase.name}</div>
              </div>
            </div>
          `,
          iconSize: [120, 100],
          iconAnchor: [60, 50],
        });

        const marker = L.marker(phase.center, { icon: customIcon }).addTo(map);
        
        // When clicking a major city marker, zoom in and open its sub-events
        marker.on("click", () => {
          handleSelectPhase(phase);
        });

        markersRef.current.push(marker);
      });
    } 
    // Case B: A Phase is active - HIDE major cities, and FADE IN only its child historical events!
    else {
      const phaseEvents = events.filter(e => e.phaseId === selectedPhaseId);

      phaseEvents.forEach(event => {
          const isSelected = event.id === selectedEventId;
  
          const customIcon = L.divIcon({
            className: "custom-div-icon",
            html: `
              <div class="relative flex flex-col items-center">
                ${isSelected ? `
                  <div class="absolute -inset-4 rounded-full bg-[#c9a84c]/30 animate-pulse blur-sm"></div>
                ` : ""}
                
                <div class="w-10 h-10 rounded-full border-2 ${isSelected ? "border-[#ffdf79] bg-[#c9a84c] text-[#0b0c10] scale-120 shadow-[0_0_15px_#c9a84c]" : "border-[#c9a84c] bg-[#1a2332]/95 text-[#f4eedb]"} flex items-center justify-center text-xl shadow-xl transition-all duration-300 hover:scale-110">
                  ${event.emoji}
                </div>
                
                <div class="mt-1.5 px-2 py-0.5 rounded border ${isSelected ? "bg-[#c9a84c] text-[#0b0c10] border-[#c9a84c]" : "bg-[#0b0c10]/90 text-[#f4eedb] border-[#c9a84c]/40"} text-[10px] font-medium font-sans whitespace-nowrap max-w-[150px] truncate shadow-lg text-center">
                ${event.arabicTitle}
              </div>
            </div>
          `,
          iconSize: [110, 70],
          iconAnchor: [55, 35],
        });

        const marker = L.marker(event.coordinates, { icon: customIcon }).addTo(map);

        marker.on("click", () => {
          setSelectedEventId(event.id);
          map.panTo(event.coordinates);
        });

        markersRef.current.push(marker);
      });
    }

  }, [selectedPhaseId, selectedEventId, phases, events]);

  // Handle active phase focus with flight animation
  const handleSelectPhase = (phase: Phase) => {
    setSelectedPhaseId(phase.id);
    setSelectedEventId(null); // Reset selected sub-event on new phase
    setTagFilter("all");

    const map = leafletMap.current;
    if (map) {
      // Calculate target zoom factoring in "Zoom Multiplier" option
      const targetZoom = zoomMultiplier ? phase.zoom + 2 : phase.zoom;
      
      // Perform cinematic camera fly zoom to show ONLY the city & nested sub-events
      map.flyTo(phase.center, targetZoom, {
        duration: 2.2,
        easeLinearity: 0.25
      });
    }
  };

  // Toggle Zoom Multiplier - "اريد أمكانية الزوم تتضاعف"
  const toggleZoomMultiplier = () => {
    const nextVal = !zoomMultiplier;
    setZoomMultiplier(nextVal);

    const map = leafletMap.current;
    if (map && activePhase) {
      const baseZoom = activePhase.zoom;
      const finalZoom = nextVal ? baseZoom + 2.5 : baseZoom; // Double/Heavily multiply zoom
      map.setZoom(finalZoom, { animate: true });
    } else if (map) {
      // If no phase is active, zoom in with deep overall view
      map.setZoom(nextVal ? 10 : 6, { animate: true });
    }
  };

  // Manual zoom handlers
  const handleZoomIn = () => {
    leafletMap.current?.zoomIn();
  };
  const handleZoomOut = () => {
    leafletMap.current?.zoomOut();
  };

  // Handle setting full route reset Focus
  const handleResetRoute = () => {
    setSelectedPhaseId(null);
    setSelectedEventId(null);
    setSearchQuery("");
    setTagFilter("all");
    
    const map = leafletMap.current;
    if (map) {
      const bounds = L.latLngBounds(FULL_ROUTE_COORDS);
      map.flyToBounds(bounds, {
        padding: [60, 60],
        duration: 2.0
      });
    }
  };

  // Focus specific event location on map
  const handleSelectEvent = (event: HistoricalEvent) => {
    setSelectedEventId(event.id);
    const map = leafletMap.current;
    if (map) {
      const targetZoom = zoomMultiplier ? 17.5 : 16;
      map.flyTo(event.coordinates, targetZoom, {
        duration: 1.5
      });
    }
  };

  return (
    <div className={`relative w-full h-screen overflow-hidden font-serif flex bg-[#0c0d12] text-[#f4eedb]`}>
      
      {/* BACKGROUND GRAPHIC ORNAMENTS */}
      <div className="absolute top-2 right-2 z-10 text-[9px] font-mono tracking-widest text-[#c9a84c]/40 pointer-events-none select-none">
        الخوارزمية الجيوهندسية لمسار عاشوراء ٦١ هـ
      </div>

      {/* ======================================================== */}
      {/* 1. INTERACTIVE FULL-SCREEN MAP EMBED */}
      {/* ======================================================== */}
      <div className="relative flex-grow h-full overflow-hidden">
        
        {/* Dynamic Class style matching chosen Theme filter logic for custom mood rendering */}
        <div 
          ref={mapRef} 
          id="leaflet-map-element"
          className={`w-full h-full transition-all duration-1000 ${
            mapStyle === "dark" 
              ? "saturate-50 contrast-115 brightness-75 hue-rotate-180 invert" 
              : mapStyle === "parchment" 
              ? "sepia-80 contrast-105 brightness-95 saturate-85" 
              : "saturate-90 contrast-100 brightness-90"
          }`}
        />

        {/* Dynamic Overlay layer to give a luxury cinematic depth gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c10]/70 via-transparent to-[#0b0c10]/20 pointer-events-none z-[2]" />

        {/* Simple elegant floating city selector centered at the top as a horizontal bar */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[999] bg-[#121620]/95 border border-[#c9a84c]/30 rounded-full p-1 flex flex-row items-center gap-1 shadow-2xl backdrop-blur-md max-w-[calc(100vw-2rem)] overflow-x-auto scrollbar-none">
          {/* Global full-path Reset view button integrated into the selector */}
          <button
            onClick={handleResetRoute}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] md:text-xs font-sans font-extrabold transition-all duration-300 hover:bg-[#c9a84c]/5 active:scale-95 cursor-pointer relative whitespace-nowrap ${
              selectedPhaseId === null
                ? "bg-gradient-to-r from-[#c9a84c] to-[#eed082] text-[#0b0c10] shadow-[0_2px_8px_rgba(201,168,76,0.35)]"
                : "text-[#f4eedb]/80 hover:text-[#ffdf79]"
            }`}
          >
            {selectedPhaseId === null && (
              <span className="absolute top-0.5 right-1.5 flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ffdf79] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#ffdf79]"></span>
              </span>
            )}
            <span className="text-xs md:text-sm">🧭</span>
            <span>المسار الكامل</span>
          </button>

          {phases.map(phase => {
            const isActive = selectedPhaseId === phase.id;
            return (
              <button
                key={phase.id}
                onClick={() => handleSelectPhase(phase)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] md:text-xs font-sans font-extrabold transition-all duration-300 hover:bg-[#c9a84c]/5 active:scale-95 cursor-pointer relative whitespace-nowrap ${
                  isActive
                    ? "bg-gradient-to-r from-[#c9a84c] to-[#eed082] text-[#0b0c10] shadow-[0_2px_8px_rgba(201,168,76,0.35)]"
                    : "text-[#f4eedb]/80 hover:text-[#ffdf79]"
                }`}
              >
                {isActive && (
                  <span className="absolute top-0.5 right-1.5 flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ffdf79] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#ffdf79]"></span>
                  </span>
                )}
                <span className="text-xs md:text-sm">{phase.icon}</span>
                <span>{phase.name}</span>
              </button>
            );
          })}
        </div>





        {/* Selected Event Detail Modal / Center Backdrop Card if open */}
        {activeEvent && (
          <div 
            onClick={() => {
              if (!isQuickEditing) {
                setSelectedEventId(null);
              }
            }}
            className="fixed inset-0 z-[1200] bg-[#0b0c10]/80 backdrop-blur-md flex items-center justify-center p-4 md:p-8 animate-fadeIn text-right"
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[85vh] bg-[#121620]/95 border-2 border-[#c9a84c] rounded-2xl p-6 md:p-8 shadow-2xl relative flex flex-col justify-between overflow-hidden animate-slideUp"
            >
              
              {/* Top premium luxury decorative boundary */}
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#c9a84c] via-[#ffe395] to-[#c9a84c]" />

              {isQuickEditing && quickEditEventData ? (
                // EDIT MODE
                <>
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#c9a84c]/20 z-10 animate-fadeIn">
                    <div className="flex items-center gap-2.5 w-full">
                      <input 
                        type="text" 
                        value={quickEditEventData.emoji} 
                        onChange={(e) => setQuickEditEventData({ ...quickEditEventData, emoji: e.target.value })}
                        className="text-2xl p-1.5 w-14 text-center bg-[#0b0c10]/90 border border-[#c9a84c]/40 rounded-xl text-[#f4eedb] focus:outline-none focus:border-[#c9a84c]"
                        maxLength={2}
                        title="أيقونة الحدث التعبيرية"
                      />
                      <div className="flex-grow">
                        <span className="text-[10px] text-[#c9a84c] block font-bold mb-0.5">اسم الموقف أو المحطة:</span>
                        <input 
                          type="text" 
                          value={quickEditEventData.arabicTitle} 
                          onChange={(e) => setQuickEditEventData({ ...quickEditEventData, arabicTitle: e.target.value })}
                          className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-1.5 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] font-sans font-bold"
                          placeholder="مثال: لقاء الحر بن يزيد"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex-grow overflow-y-auto custom-scrollbar pr-2 space-y-4 my-2 z-10">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">تاريخ المحطة:</label>
                        <input 
                          type="text" 
                          value={quickEditEventData.date} 
                          onChange={(e) => setQuickEditEventData({ ...quickEditEventData, date: e.target.value })}
                          className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-2.5 py-1.5 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] font-sans"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">نوع الموقف (التصنيف):</label>
                        <select 
                          value={quickEditEventData.tag} 
                          onChange={(e) => setQuickEditEventData({ ...quickEditEventData, tag: e.target.value })}
                          className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-2.5 py-1.5 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] cursor-pointer"
                        >
                          <option value="موقف">موقف</option>
                          <option value="خطبة">خطبة</option>
                          <option value="وداع">وداع</option>
                          <option value="نزول">نزول</option>
                          <option value="معركة">معركة</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">تفاصيل الحدث التاريخي:</label>
                      <textarea 
                        rows={4}
                        value={quickEditEventData.description} 
                        onChange={(e) => setQuickEditEventData({ ...quickEditEventData, description: e.target.value })}
                        className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-1.5 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] font-sans leading-relaxed text-justify"
                      />
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#0b0c10]/70 border border-[#c9a84c]/30 space-y-2">
                      <div>
                        <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">المقولة أو الشاهد التاريخي البارز:</label>
                        <textarea 
                          rows={2}
                          value={quickEditEventData.quote || ""} 
                          onChange={(e) => setQuickEditEventData({ ...quickEditEventData, quote: e.target.value })}
                          className="w-full bg-[#121620]/95 border border-[#c9a84c]/40 rounded-xl px-2.5 py-1.5 text-xs text-[#ffe395] italic focus:outline-none focus:border-[#c9a84c] text-justify font-sans"
                          placeholder="أدخل مقولة مأثورة أو شاهد غني..."
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[#c9a84c]/70 font-bold block mb-1">صاحب المقولة:</label>
                        <input 
                          type="text" 
                          value={quickEditEventData.quoteAuthor || ""} 
                          onChange={(e) => setQuickEditEventData({ ...quickEditEventData, quoteAuthor: e.target.value })}
                          className="w-full bg-[#121620]/95 border border-[#c9a84c]/45 rounded-xl px-2.5 py-1 text-xs text-[#f4eedb] focus:outline-none"
                          placeholder="مثال: الإمام الحسين (ع)"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#c9a84c]/10 flex justify-end gap-2 z-10 font-sans">
                    <button
                      onClick={() => setIsQuickEditing(false)}
                      className="px-4 py-1.5 rounded-lg border border-[#c9a84c]/30 text-xs text-[#f4eedb]/85 hover:bg-[#c9a84c]/10"
                    >
                      إلغاء التعديل
                    </button>
                    <button
                      onClick={() => {
                        handleSaveEvent(quickEditEventData);
                        setIsQuickEditing(false);
                      }}
                      className="px-5 py-1.5 rounded-lg bg-[#c9a84c] text-[#0b0c10] text-xs font-bold hover:bg-[#ffe395] transition-colors shadow-lg"
                    >
                      حفظ التعديلات الحالية ✅
                    </button>
                  </div>
                </>
              ) : (
                // VIEW MODE
                <>
                  {/* Header block with date and status labels */}
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#c9a84c]/20 z-10">
                    <div className="flex items-center gap-2.5">
                      <span className="text-3xl p-1.5 bg-[#c9a84c]/10 rounded-xl">{activeEvent.emoji}</span>
                      <div>
                        <span className="text-[11px] font-mono font-extrabold text-[#c9a84c] tracking-wider block">{activeEvent.date}</span>
                        <span className="bg-[#c9a84c]/15 text-[#c9a84c] text-[9px] px-2 py-0.5 rounded font-sans font-bold">
                          {activeEvent.tag}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Main Content Section - Scrollable for longer text */}
                  <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-4 my-2 z-10">
                    <h3 className="text-xl md:text-2xl font-black text-[#ffdf79] leading-tight pr-2.5 border-r-4 border-[#c9a84c] font-sans">
                      {activeEvent.arabicTitle}
                    </h3>

                    <p className="text-xs md:text-sm text-[#f4eedb] leading-relaxed text-justify font-sans whitespace-pre-line">
                      {activeEvent.description}
                    </p>

                    {activeEvent.quote && (
                      <div className="p-4 rounded-xl bg-[#0b0c10]/85 border-r-4 border-r-[#c9a84c] border border-[#c9a84c]/20 relative overflow-hidden">
                        <div className="absolute top-1 left-2 text-3xl text-[#c9a84c]/10 font-serif">“</div>
                        <div className="text-[10px] text-[#c9a84c] font-bold mb-1">مقولة أو شهادة مأثورة:</div>
                        <p className="text-xs md:text-sm text-[#ffe395] italic leading-relaxed text-justify relative z-10 font-sans">
                          "{activeEvent.quote}"
                        </p>
                        <div className="text-[10px] text-[#f4eedb]/50 text-left mt-2">— {activeEvent.quoteAuthor}</div>
                      </div>
                    )}
                  </div>

                  {/* Footer Actions */}
                  <div className="pt-3 border-t border-[#c9a84c]/10 flex justify-between items-center gap-2 z-10">
                    <button
                      onClick={handleStartQuickEdit}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1a2332] border border-[#c9a84c]/40 text-[#c9a84c] font-sans text-xs font-semibold hover:bg-[#c9a84c]/10 transition-all duration-300 shadow active:scale-95"
                      title="✍️ تعديل نصوص هذه الفعالية"
                    >
                      ✏️ تعديل هذا النص
                    </button>

                    <button
                      onClick={() => setSelectedEventId(null)}
                      className="px-5 py-2 rounded-xl bg-[#c9a84c] text-[#0b0c10] text-xs font-bold font-sans hover:bg-[#ffe395] transition-colors shadow-lg"
                    >
                      العودة لتصفح مسار الأحرار
                    </button>
                  </div>
                </>
              )}

            </div>
          </div>
        )}

        {/* Dynamic bottom controls container */}
        <div className="absolute bottom-4 right-4 z-[999] flex flex-row items-center gap-2 font-sans shadow-2xl backdrop-blur-md rounded-full px-2 py-1.5 border border-[#c9a84c]/20 bg-[#121620]/95">
          {/* Reset original data button */}
          <button
            onClick={handleResetToDefaults}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10131d] border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-all duration-300 text-[10px] md:text-xs font-bold cursor-pointer hover:scale-105 active:scale-95"
            title="إعادة ضبط جميع النصوص والمقولات للحالة الأصلية"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط النصوص الأصلية</span>
          </button>

          {/* Edit current Phase info if active */}
          {activePhase && (
            <button
              onClick={() => {
                setEditPhaseData({ ...activePhase });
                setIsEditingPhase(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10131d] border border-[#c9a84c]/40 text-[#c9a84c] hover:bg-[#c9a84c] hover:text-[#0b0c10] transition-all duration-300 text-[10px] md:text-xs font-bold cursor-pointer hover:scale-105 active:scale-95 animate-fadeIn"
            >
              <Sparkles className="w-3.5 h-3.5 text-inherit" />
              <span>تعديل مرحلة "{activePhase.name}"</span>
            </button>
          )}

          {/* Spiritual Reflection Agenda button */}
          <button
            onClick={() => setShowSpiritualReflection(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10131d] border border-[#c9a84c]/35 text-[#c9a84c] hover:bg-[#c9a84c]/20 transition-all duration-300 text-[10px] md:text-xs font-bold cursor-pointer hover:scale-105 active:scale-95"
          >
            <BookMarked className="w-3.5 h-3.5 text-inherit" />
            <span>الدروس والعِبر</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* EDIT PHASE INFO MODAL */}
        {/* ======================================================== */}
        {isEditingPhase && editPhaseData && (
          <div 
            onClick={() => setIsEditingPhase(false)}
            className="fixed inset-0 z-[1300] bg-[#0b0c10]/95 backdrop-blur-md flex items-center justify-center p-4 text-right animate-fadeIn"
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-[#121620]/95 border-2 border-[#c9a84c] rounded-2xl p-6 shadow-2xl relative"
            >
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#c9a84c] via-[#ffe395] to-[#c9a84c]" />
              
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#c9a84c]/20">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🏛️</span>
                  <h3 className="text-lg font-bold text-[#c9a84c]">تعديل بيانات {editPhaseData.name}</h3>
                </div>
                <button 
                  onClick={() => setIsEditingPhase(false)}
                  className="text-[#f4eedb]/60 hover:text-[#f4eedb] text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">اسم المرحلة الحركي:</label>
                  <input 
                    type="text" 
                    value={editPhaseData.name} 
                    onChange={(e) => setEditPhaseData({ ...editPhaseData, name: e.target.value })}
                    className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-2 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">الوصف التاريخي العام للمرحلة:</label>
                  <textarea 
                    rows={4}
                    value={editPhaseData.description} 
                    onChange={(e) => setEditPhaseData({ ...editPhaseData, description: e.target.value })}
                    className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-2 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] transition-colors font-sans leading-relaxed text-justify"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">المقولة البارزة المعروضة لهذه المرحلة:</label>
                  <textarea 
                    rows={2}
                    value={editPhaseData.bannerQuote || ""} 
                    onChange={(e) => setEditPhaseData({ ...editPhaseData, bannerQuote: e.target.value })}
                    className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-2 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] transition-colors font-sans leading-relaxed text-[#ffe395]"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-[#c9a84c] font-bold block mb-1">قائل المقولة الأبرز وصاحب الموقف:</label>
                  <input 
                    type="text" 
                    value={editPhaseData.bannerAuthor || ""} 
                    onChange={(e) => setEditPhaseData({ ...editPhaseData, bannerAuthor: e.target.value })}
                    className="w-full bg-[#0b0c10]/95 border border-[#c9a84c]/40 rounded-xl px-3 py-2 text-xs text-[#f4eedb] focus:outline-none focus:border-[#c9a84c] transition-colors"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 font-sans">
                <button
                  onClick={() => setIsEditingPhase(false)}
                  className="px-4 py-1.5 rounded-lg border border-[#c9a84c]/20 text-xs text-[#f4eedb]/80 hover:bg-[#c9a84c]/10"
                >
                  إلغاء
                </button>
                <button
                  onClick={() => {
                    handleSavePhase(editPhaseData);
                    setIsEditingPhase(false);
                  }}
                  className="px-5 py-1.5 rounded-lg bg-[#c9a84c] text-[#0b0c10] text-xs font-bold hover:bg-[#ffe395] transition-colors shadow-lg"
                >
                  حفظ التغييرات
                </button>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* ======================================================== */}
      {/* 3. SPIRITUAL REFLECTION PANEL MODAL */}
      {/* ======================================================== */}
      {showSpiritualReflection && (
        <div className="fixed inset-0 z-[1100] bg-[#0b0c10]/85 backdrop-blur-md flex items-center justify-center p-4 transition-all animate-fadeIn">
          <div className="w-full max-w-2xl bg-[#121620] border-2 border-[#c9a84c] rounded-2xl p-6 shadow-2xl relative overflow-hidden">
            
            {/* Top decorative pattern */}
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#c9a84c] via-[#ffe395] to-[#c9a84c]" />

            <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#c9a84c]/20">
              <div className="flex items-center gap-2">
                <BookMarked className="w-5 h-5 text-[#c9a84c]" />
                <h3 className="text-lg font-bold text-[#c9a84c]">أجندة الدروس والعبر لركب الشهادة</h3>
              </div>
              <button 
                onClick={() => setShowSpiritualReflection(false)}
                className="text-[#f4eedb]/60 hover:text-[#f4eedb] text-sm"
              >
                ✕ إغلاق التصفح
              </button>
            </div>

            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar text-right">
              
              <div className="p-3.5 rounded-xl bg-[#0b0c10]/60 border border-[#c9a84c]/10">
                <h4 className="text-xs font-bold text-[#ffdf79] mb-1">١. درس البصيرة السياسية ونقد الغفلة</h4>
                <p className="text-xs text-[#f4eedb]/90 leading-relaxed text-justify">
                  لم تكن حركة الحسين مجرد ردة فعل؛ بل كانت تفتيتاً حقيقياً لأجهزة التضليل الأموي الذي استثمر في التجهيل والمال وسلب الإرادة. خروج الحسين مع النساء فضح الطبيعة الفاشية ليزيد في الصميم.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b0c10]/60 border border-[#c9a84c]/10">
                <h4 className="text-xs font-bold text-[#ffdf79] mb-1">٢. درس الأخلاقيات الحسينية (سقي كتيبة الحر بن يزيد نموذجاً)</h4>
                <p className="text-xs text-[#f4eedb]/90 leading-relaxed text-justify">
                  الإمام الحسين يعلّمنا أن النضال لا يبرر انتهاك الإنسانية. بالرغم من أن الحر وجيشه جاءوا لقطع الطريق عليه، إلا أنه سقاهم هم وجميع خيلهم بالماء في صحراء شديدة القحط، تجسيداً لرحمة الرسالة الإسلامية.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b0c10]/60 border border-[#c9a84c]/10">
                <h4 className="text-xs font-bold text-[#ffdf79] mb-1">٣. درس الحرية والنقاء المطلق (موقف الزبالة والمحنة الصادقة)</h4>
                <p className="text-xs text-[#f4eedb]/90 leading-relaxed text-justify">
                  لم يكن الحسين يطمع في عدد هائل ملوث بالطموح الدنيوي. عندما بلغه مقتل أتباعه بالكوفة، سمح للكل بالانصراف قائلاً لا ذنب عليكم. أراد ثلة صادقة مستعدة للتضحية دون زيف أو رغبة مادية.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b0c10]/60 border border-[#c9a84c]/10">
                <h4 className="text-xs font-bold text-[#ffdf79] mb-1">٤. درس الحفاظ على المقدرات وحرمة بيت الله الحرام</h4>
                <p className="text-xs text-[#f4eedb]/90 leading-relaxed text-justify">
                  الخروج يوم التروية وفسخ الحج قبل يوم النحر يبرهن أن الحسين رفض تحويل الكعبة المكرمة ومكة ساحة للقتال وإراقة الدماء، مفضلاً الموت في عراء كربلاء ولا أن يستباح بدمه بيت الله العتيق.
                </p>
              </div>

            </div>

            <div className="mt-5 text-center">
              <button 
                onClick={() => setShowSpiritualReflection(false)}
                className="px-5 py-2 rounded-xl bg-[#c9a84c] text-[#0b0c10] text-xs font-bold font-sans hover:bg-[#ffe395] transition-colors"
              >
                فهمت العبرة والدروس
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
