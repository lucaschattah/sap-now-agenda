sap.ui.define([], function() {
    "use strict";
    return {
        typeToColor: function(sType) {
            var map = {
                "Keynote":               "Type01",
                "Meet the Expert":       "Type02",
                "Customer Success Story":"Type08",
                "Solution Demo":         "Type06",
                "Overview":              "Type09",
                "Myth-Buster Session":   "Type03",
                "Experience Center":     "Type05",
                "meeting":               "Type04"
            };
            return map[sType] || "Type01";
        },
        timeStr: function(sTime) {
            return sTime ? sTime.substring(0, 5) : "";
        },
        toDate: function(sTime, iDay) {
            if (!sTime) return null;
            var parts = sTime.substring(0, 5).split(":");
            var dayOfMonth = (parseInt(iDay) === 2) ? 10 : 9;
            var d = new Date(2026, 8, dayOfMonth);
            d.setHours(parseInt(parts[0]), parseInt(parts[1]), 0, 0);
            return d;
        },
        timeRange: function(sStart, sEnd) {
            return (sStart ? sStart.substring(0, 5) : "") + " – " + (sEnd ? sEnd.substring(0, 5) : "");
        },
        accTypeLabel: function(sType) {
            return sType === "acceleration" ? "Aceleração" : "Geração de Demanda";
        },
        participantNames: function(val) {
            if (!val) return "";
            var arr = typeof val === "string" ? JSON.parse(val) : val;
            return (arr || []).map(function(p) { return p.name || p; }).join(", ");
        },
        sapParticipantNames: function(val) {
            if (!val) return "";
            var arr = typeof val === "string" ? JSON.parse(val) : val;
            return (arr || []).join(", ");
        }
    };
});
