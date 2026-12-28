sap.ui.define([
    "sap/ui/core/mvc/Controller"
], function(Controller) {
    "use strict";

    var GRID_START_H = 9;
    var GRID_END_H   = 20;
    var HOURS = [];
    for (var hh = GRID_START_H; hh < GRID_END_H; hh++) {
        HOURS.push((hh < 10 ? "0" : "") + hh + ":00");
    }

    function toMin(t) {
        if (!t) return 0;
        var p = t.split(":"); return parseInt(p[0]) * 60 + parseInt(p[1] || 0);
    }
    function _esc(s) {
        return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;")
            .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
    }

    var CSS_SALAS = [
        "<style>",
        ":root{",
        "--sapBackgroundColor:#f5f6f7;--sapBaseColor:#fff;--sapShell_BorderColor:#d9d9d9;",
        "--sapButton_BorderColor:#bcc3ca;--sapTitleColor:#131e29;--sapContent_LabelColor:#6a6d70;",
        "--hour-h:72px;",
        "}",
        "#salas-grid-wrap{overflow:auto;background:var(--sapBackgroundColor);position:relative}",
        ".sg{border-collapse:collapse;table-layout:fixed;background:var(--sapBaseColor);font-family:'72',Arial,sans-serif}",
        ".sg .th-group-empty{background:var(--sapBackgroundColor);border-right:1px solid var(--sapShell_BorderColor);position:sticky;top:0;left:0;z-index:30}",
        ".sg .th-col{font-size:.8125rem;font-weight:700;text-align:center;padding:8px 4px;border-right:1px solid #dde4ec;border-bottom:2px solid #bcc8d8;position:sticky;top:0;z-index:19;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".sg .th-col.mr{background:#f3e8ff;color:#3b0070;border-right:2px solid #bcc8d8}",
        ".sg .th-col.eb{background:#e8f4ff;color:#00244d}",
        ".sg .td-time{font-size:.75rem;font-weight:700;color:var(--sapTitleColor);text-align:right;padding:0 .5rem 0 0;vertical-align:top;padding-top:3px;background:var(--sapBackgroundColor);border-right:1px solid var(--sapShell_BorderColor);height:var(--hour-h);position:sticky;left:0;z-index:10;white-space:nowrap;border-bottom:1px solid #d2d8df}",
        ".sg .td-hour{height:var(--hour-h);border-right:1px solid #eeeff0;border-bottom:1px solid #dde4ec;vertical-align:top;position:relative;transition:background 80ms}",
        ".sg .td-hour.mr{border-right:2px solid #bcc8d8}",
        ".sg .appt{position:absolute;left:2px;right:2px;border-radius:.375rem;padding:3px 6px;font-size:.6875rem;font-weight:600;line-height:1.3;overflow:hidden;cursor:pointer;border-left:3px solid;box-shadow:0 0 2px rgba(34,53,72,.15);transition:box-shadow 120ms,opacity 120ms;display:flex;flex-direction:column;justify-content:flex-start;min-height:14px;box-sizing:content-box}",
        ".sg .appt:hover{box-shadow:0 0 6px rgba(34,53,72,.25);opacity:.92}",
        ".sg .appt.mr{background:#f3e8ff;border-left-color:#8f3fbf;color:#3b0070}",
        ".sg .appt.eb{background:#e8f4ff;border-left-color:#0070f2;color:#00244d}",
        ".sg .appt .appt-time{font-size:.5625rem;font-weight:400;opacity:.75;white-space:nowrap}",
        ".sg .appt .appt-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".sg .appt .appt-sub{font-size:.625rem;font-weight:400;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3}",
        ".sg-legend{background:var(--sapBaseColor);border-top:1px solid var(--sapShell_BorderColor);padding:.375rem 1rem;display:flex;align-items:center;gap:1rem;font-size:.75rem;flex-shrink:0}",
        ".sg-legend .leg{display:flex;align-items:center;gap:5px;color:var(--sapContent_LabelColor)}",
        ".sg-legend .leg-dot{width:10px;height:10px;border-radius:.1875rem;flex-shrink:0}",
        "#sn-now-line-salas{position:absolute;left:0;height:2px;background:#0070f2;pointer-events:none;z-index:15}",
        "#sn-now-line-salas::before{content:'';position:absolute;left:0;top:-4px;width:8px;height:8px;border-radius:50%;background:#0070f2;transform:translateX(-50%)}",
        ".sg .keynote-band{position:absolute;left:0;right:0;background:rgba(255,140,0,.18);border-top:2px solid #e76500;border-bottom:2px solid #e76500;z-index:12;display:flex;align-items:center;padding-left:56px;gap:.5rem;pointer-events:none;box-sizing:border-box}",
        ".sg .keynote-band-label{font-size:.75rem;font-weight:700;color:#4a2200;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}",
        ".sg .keynote-band-time{font-size:.6875rem;color:#4a2200;white-space:nowrap;margin-right:.5rem}",
        "</style>"
    ].join("\n");

    return Controller.extend("sapnow.controller.Salas", {

        onInit: function() {
            sap.ui.getCore().getEventBus().subscribe(
                "sapnow", "mrSaved", this._onAppointmentsRefreshed, this
            );
        },

        onExit: function() {
            sap.ui.getCore().getEventBus().unsubscribe(
                "sapnow", "mrSaved", this._onAppointmentsRefreshed, this
            );
            if (this._nowLineTimer) clearInterval(this._nowLineTimer);
        },

        onAfterRendering: function() {
            if (this._rendered) return;
            this._rendered = true;
            var oAgenda = this.getOwnerComponent().getModel("agenda");
            if ((oAgenda.getProperty("/appointments") || []).length > 0) {
                this._renderGrid(oAgenda);
            }
        },

        _onAppointmentsRefreshed: function() {
            var oAgenda = this.getOwnerComponent().getModel("agenda");
            this._renderGrid(oAgenda);
        },

        _renderGrid: function(oModel, zoom) {
            var oHtml = this.byId("htmlSalasGrid");
            if (!oHtml) return;

            zoom = zoom || this._zoom || parseInt(localStorage.getItem("sapnow_zoom") || "100");
            this._zoom = zoom;

            var appointments = oModel.getProperty("/appointments") || [];
            var people       = oModel.getProperty("/people")       || [];
            var keynotes     = oModel.getProperty("/keynotes")     || [];

            var personMap = {};
            people.forEach(function(p) { personMap[p.id] = p.name; });

            var html = CSS_SALAS + this._buildTable(appointments, personMap, zoom);

            var domRef = oHtml.getDomRef();
            var that = this;
            if (domRef) {
                domRef.innerHTML = html;
                requestAnimationFrame(function() {
                    that._renderKeynoteBands(keynotes, zoom);
                    that._startNowLineTicker();
                });
            } else {
                oHtml.setContent(html);
                oHtml.invalidate();
                setTimeout(function() {
                    that._renderKeynoteBands(keynotes, zoom);
                    that._startNowLineTicker();
                }, 60);
            }
        },

        _buildTable: function(appointments, personMap, zoom) {
            zoom = zoom || 100;
            var hourH  = Math.round(72  * zoom / 100);
            var colW   = Math.round(280 * zoom / 100);
            var TIME_W = 52;

            // Dedupe by id
            var seen = {};
            var deduped = appointments.filter(function(a) {
                if (seen[a.id]) return false; seen[a.id] = true; return true;
            });

            var mrAppts = deduped.filter(function(a) { return a.meeting_type === "meeting_room"; });
            var ebAppts = deduped.filter(function(a) { return a.meeting_type === "expert_bar"; });

            function positionCol(appts) {
                var items = appts.map(function(a) {
                    var startMin = toMin(a.start_time);
                    var endMin   = toMin(a.end_time);
                    if (!startMin || endMin <= startMin) return null;
                    var firstHi = -1;
                    for (var hi = 0; hi < HOURS.length; hi++) {
                        var rowStart = (GRID_START_H + hi) * 60;
                        var rowEnd   = rowStart + 60;
                        if (startMin < rowEnd && endMin > rowStart) { firstHi = hi; break; }
                    }
                    if (firstHi === -1) return null;
                    var topPx    = Math.round(((startMin - (GRID_START_H + firstHi) * 60) / 60) * hourH);
                    var heightPx = Math.max(14, Math.round((endMin - startMin) / 60 * hourH) - 2);
                    return { appt: a, topPx: topPx, heightPx: heightPx, firstHi: firstHi };
                }).filter(Boolean);

                // Lane assignment
                items.sort(function(a, b) { return toMin(a.appt.start_time) - toMin(b.appt.start_time); });
                var laneEnds = [];
                items.forEach(function(item) {
                    var s = toMin(item.appt.start_time), e = toMin(item.appt.end_time);
                    var placed = false;
                    for (var li = 0; li < laneEnds.length; li++) {
                        if (s >= laneEnds[li]) { item.lane = li; laneEnds[li] = e; placed = true; break; }
                    }
                    if (!placed) { item.lane = laneEnds.length; laneEnds.push(e); }
                });
                var totalLanes = laneEnds.length || 1;
                items.forEach(function(it) { it.totalLanes = totalLanes; });

                // Group by firstHi
                var byHour = {};
                for (var i = 0; i < HOURS.length; i++) byHour[i] = [];
                items.forEach(function(item) { byHour[item.firstHi].push(item); });
                return byHour;
            }

            var mrByHour = positionCol(mrAppts);
            var ebByHour = positionCol(ebAppts);

            var html = [];
            html.push("<div id='salas-grid-wrap' style='position:relative'>");
            html.push("<table class='sg' style='width:" + (TIME_W + colW * 2) + "px'>");
            html.push("<colgroup><col style='width:" + TIME_W + "px'>");
            html.push("<col style='width:" + colW + "px'><col style='width:" + colW + "px'>");
            html.push("</colgroup><thead><tr>");
            html.push("<th class='th-group-empty'></th>");
            html.push("<th class='th-col mr'>Meeting Room</th>");
            html.push("<th class='th-col eb'>Expert Bar</th>");
            html.push("</tr></thead><tbody>");

            function renderCol(byHour, hi, cls) {
                var out = [];
                (byHour[hi] || []).forEach(function(item) {
                    var a    = item.appt;
                    var pctW = 100 / (item.totalLanes || 1);
                    var pctL = (item.lane || 0) * pctW;
                    var tStr = (a.start_time || "").substring(0, 5) + " – " + (a.end_time || "").substring(0, 5);
                    var sub1 = (cls === "mr") ? (a.responsible || "") : "";
                    var sub2 = (cls === "mr") ? (a.company || "") : "";
                    var subEB = (cls === "eb") ? (Array.isArray(a.sap_participants)
                        ? a.sap_participants.join(", ")
                        : (personMap[a.person_id] || "")) : "";
                    out.push("<div class='appt " + cls + "' data-appt-id='" + a.id + "'" +
                        " style='top:" + item.topPx + "px;height:" + item.heightPx + "px;" +
                        "left:calc(" + pctL + "% + 2px);right:calc(" + (100 - pctL - pctW) + "% + 2px);z-index:5'>");
                    if (item.heightPx > 16) out.push("<span class='appt-time'>" + _esc(tStr) + "</span>");
                    out.push("<span class='appt-title'>" + _esc(a.title || "") + "</span>");
                    if (item.heightPx > 36) {
                        if (sub1) out.push("<span class='appt-sub'>" + _esc(sub1) + "</span>");
                        if (sub2) out.push("<span class='appt-sub'>" + _esc(sub2) + "</span>");
                        if (subEB) out.push("<span class='appt-sub'>" + _esc(subEB) + "</span>");
                    }
                    out.push("</div>");
                });
                return out.join("");
            }

            HOURS.forEach(function(hour, hi) {
                html.push("<tr>");
                html.push("<td class='td-time' style='height:" + hourH + "px'>" + hour + "</td>");
                html.push("<td class='td-hour mr' style='height:" + hourH + "px;overflow:visible'>" + renderCol(mrByHour, hi, "mr") + "</td>");
                html.push("<td class='td-hour eb' style='height:" + hourH + "px;overflow:visible'>" + renderCol(ebByHour, hi, "eb") + "</td>");
                html.push("</tr>");
            });

            html.push("</tbody></table></div>");
            html.push("<div class='sg-legend'>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#f3e8ff;border:1.5px solid #8f3fbf'></span>Meeting Room</span>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#e8f4ff;border:1.5px solid #0070f2'></span>Expert Bar</span>");
            html.push("</div>");

            return html.join("");
        },

        _renderKeynoteBands: function(keynotes, zoom) {
            var wrap = document.getElementById("salas-grid-wrap");
            if (!wrap) return;
            wrap.querySelectorAll(".keynote-band").forEach(function(el) { el.remove(); });
            if (!keynotes || !keynotes.length) return;

            var tds = wrap.querySelectorAll("tbody td.td-time");
            if (!tds.length) return;
            var hourH    = (tds.length >= 2) ? (tds[1].offsetTop - tds[0].offsetTop)
                         : Math.round(72 * ((zoom || this._zoom || 100) / 100));
            var table    = wrap.querySelector("table.sg");
            var tableTop = table ? table.offsetTop : 0;

            keynotes.forEach(function(k) {
                var startMin = toMin(k.start_time);
                var endMin   = toMin(k.end_time);
                if (!startMin || endMin <= startMin) return;

                var startHi     = Math.floor(startMin / 60) - GRID_START_H;
                var startTd     = tds[Math.max(0, startHi)];
                if (!startTd) return;
                var minIntoHour = startMin - (GRID_START_H + startHi) * 60;
                var topPx    = tableTop + startTd.offsetTop + (minIntoHour / 60) * hourH;
                var heightPx = Math.max(20, ((endMin - startMin) / 60) * hourH);

                var band = document.createElement("div");
                band.className = "keynote-band";
                band.style.top    = topPx + "px";
                band.style.height = heightPx + "px";
                band.innerHTML =
                    "<span style='font-size:.6875rem;color:#e76500;font-weight:800;margin-right:.25rem'>★</span>" +
                    "<span class='keynote-band-label'>" + _esc(k.title) + "</span>" +
                    "<span class='keynote-band-time'>" +
                        (k.start_time ? k.start_time.substring(0, 5) : "") + " – " +
                        (k.end_time   ? k.end_time.substring(0, 5)   : "") +
                    "</span>";
                wrap.appendChild(band);
            });
        },

        _startNowLineTicker: function() {
            var that = this;
            if (this._nowLineTimer) clearInterval(this._nowLineTimer);
            this._nowLineTimer = setInterval(function() { that._renderNowLine(); }, 60000);
            this._renderNowLine();
        },

        _renderNowLine: function() {
            var wrap = document.getElementById("salas-grid-wrap");
            if (!wrap) return;
            var now = new Date();
            var existing = document.getElementById("sn-now-line-salas");
            var h = now.getHours(), m = now.getMinutes();
            if (h < GRID_START_H || h >= GRID_END_H) {
                if (existing) existing.remove();
                return;
            }
            var firstTd = wrap.querySelector("tbody td.td-time");
            if (!firstTd) return;
            var tbodyOffset = firstTd.offsetTop;
            var hourH = firstTd.offsetHeight || Math.round(72 * (this._zoom || 100) / 100);
            var elapsedMin = (h - GRID_START_H) * 60 + m;
            var top = tbodyOffset + (elapsedMin / 60) * hourH;
            if (!existing) {
                existing = document.createElement("div");
                existing.id = "sn-now-line-salas";
                wrap.appendChild(existing);
            }
            existing.style.top   = top + "px";
            existing.style.width = wrap.scrollWidth + "px";
        }
    });
});
