sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sapnow/model/formatter"
], function(Controller, formatter) {
    "use strict";

    // Grid runs 09:00–20:00, one row per hour (each td = 60min height)
    var GRID_START_H = 9;
    var GRID_END_H   = 20;
    var HOURS = [];
    for (var hh = GRID_START_H; hh < GRID_END_H; hh++) {
        HOURS.push((hh < 10 ? "0" : "") + hh + ":00");
    }

    // Slots for meeting-type select (every 30min 09:00–20:00)
    var SLOTS = [];
    for (var sh = 9; sh <= 20; sh++) {
        SLOTS.push((sh < 10 ? "0" : "") + sh + ":00");
        if (sh < 20) SLOTS.push((sh < 10 ? "0" : "") + sh + ":30");
    }

    var TYPE_COLORS = {
        meeting:      { bg: "#eafae9", border: "#256f3a", text: "#0f3d18", label: "Meeting"       },
        session:      { bg: "#fef7e0", border: "#e76500", text: "#4a2200", label: "Sessão"        },
        internal:     { bg: "#e8f4ff", border: "#0070f2", text: "#00244d", label: "Interno"       },
        other:        { bg: "#f2f2f2", border: "#8c9ba5", text: "#3d3d3d", label: "Outro"         },
        meeting_room:    { bg: "#f3e8ff", border: "#8f3fbf", text: "#3b0070", label: "Meeting Room"  },
        expert_bar:      { bg: "#e8f4ff", border: "#0070f2", text: "#00244d", label: "Expert Bar"    },
        other_location:  { bg: "#f2f2f2", border: "#8c9ba5", text: "#3d3d3d", label: "Outro Local"   }
    };

    // HTML-escape for attribute values and inline text
    function _esc(s) {
        return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
    }

    var GROUP_META = [
        { name: "SSE",            cls: "sse",  roleGroup: "SSE"            },
        { name: "SDE",            cls: "sde",  roleGroup: "SDE"            },
        { name: "Solution Adv.",  cls: "sol",  roleGroup: "Solution Adv."  },
        { name: "Exec. Sponsors", cls: "exec", roleGroup: "Exec. Sponsors" }
    ];

    // SAP participants for Meeting Room Smart Input
    var SAP_PARTICIPANTS = [
        { group: "SSE",            members: ["Ana F.", "Bruno C.", "Carla S.", "Diego M.", "Eduardo L.", "Fernanda R."] },
        { group: "SDE",            members: ["Gabriela O.", "Henrique A.", "Isabel T."] },
        { group: "Solution Adv.",  members: ["João P.", "Larissa N.", "Marcos V."] },
        { group: "Exec. Sponsors", members: ["Natalia B.", "Pedro K.", "Rafael D.", "Sofia G."] }
    ];

    // SAP Now Brazil 2026 — available rooms
    var MR_ROOMS = ["MR-01", "MR-02", "MR-03", "MR-04", "MR-05", "MR-06", "MR-07", "MR-08"];
    var EB_ROOMS = ["EB-01", "EB-02", "EB-03", "EB-04"];

    // Convert "HH:MM" or "HH:MM:SS" to minutes from midnight
    function toMin(sTime) {
        if (!sTime) return 0;
        var parts = sTime.split(":");
        return parseInt(parts[0]) * 60 + parseInt(parts[1] || 0);
    }

    function fmt2(n) { return (n < 10 ? "0" : "") + n; }

    var CSS = [
        "<style>",
        ":root{",
        "--sapBackgroundColor:#f5f6f7;--sapBaseColor:#fff;--sapShell_BorderColor:#d9d9d9;",
        "--sapButton_BorderColor:#bcc3ca;--sapButton_Emphasized_Background:#0070f2;",
        "--sapButton_TextColor:#0064d9;--sapTitleColor:#131e29;--sapContent_LabelColor:#6a6d70;",
        "--appt-meeting-bg:#eafae9;--appt-meeting-border:#256f3a;--appt-meeting-text:#0f3d18;",
        "--appt-session-bg:#fef7e0;--appt-session-border:#e76500;--appt-session-text:#4a2200;",
        "--appt-internal-bg:#e8f4ff;--appt-internal-border:#0070f2;--appt-internal-text:#00244d;",
        "--appt-other-bg:#f2f2f2;--appt-other-border:#8c9ba5;--appt-other-text:#3d3d3d;",
        "--hour-h:72px;--person-col-w:130px;",
        "}",
        "#sapnow-grid-wrap{overflow:auto;background:var(--sapBackgroundColor)}",
        ".pg{border-collapse:collapse;table-layout:fixed;background:var(--sapBaseColor);font-family:'72',Arial,sans-serif}",
        ".pg .th-group{font-size:.6875rem;font-weight:700;letter-spacing:.05em;text-align:center;padding:5px 4px;color:#fff;border-right:2px solid #fff;position:sticky;top:0;z-index:20}",
        ".pg .th-group.sse{background:#002a86}.pg .th-group.sde{background:#0057a8}.pg .th-group.sol{background:#107e3e}.pg .th-group.exec{background:#354a5e}",
        ".pg .th-group-empty{background:var(--sapBackgroundColor);border-right:1px solid var(--sapShell_BorderColor);position:sticky;top:0;left:0;z-index:30}",
        ".pg .th-person{font-size:.75rem;font-weight:600;text-align:center;padding:5px 4px;background:#f0f4f9;color:#0057a8;border-right:1px solid #dde4ec;border-bottom:2px solid #bcc8d8;position:sticky;top:26px;z-index:19;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".pg .th-person.last-in-group{border-right:2px solid #bcc8d8}",
        ".pg .th-person-empty{background:var(--sapBackgroundColor);position:sticky;top:26px;left:0;z-index:29;border-right:1px solid var(--sapShell_BorderColor);border-bottom:2px solid #bcc8d8}",
        // Time column
        ".pg .td-time{font-size:.6875rem;color:var(--sapContent_LabelColor);text-align:right;padding:0 .5rem 0 0;vertical-align:top;padding-top:3px;background:var(--sapBackgroundColor);border-right:1px solid var(--sapShell_BorderColor);height:var(--hour-h);position:sticky;left:0;z-index:10;white-space:nowrap;border-bottom:1px solid #d2d8df;font-weight:700;font-size:.75rem;color:var(--sapTitleColor)}",
        // Hour cell — position:relative, fixed height, click area for new appointment
        ".pg .td-hour{height:var(--hour-h);border-right:1px solid #eeeff0;border-bottom:1px solid #dde4ec;vertical-align:top;position:relative;cursor:pointer;transition:background 80ms}",
        ".pg .td-hour:hover{background:#f0f7ff}",
        ".pg .td-hour.last-in-group{border-right:2px solid #bcc8d8}",
        ".pg .new-hint{position:absolute;inset:2px;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity 80ms}",
        ".pg .new-hint span{background:#0070f2;color:#fff;font-size:.625rem;font-weight:600;padding:1px 6px;border-radius:.75rem;white-space:nowrap}",
        ".pg .td-hour:hover .new-hint{opacity:1}",
        // Appointments — absolute inside td-hour
        ".pg .appt{position:absolute;left:2px;right:2px;border-radius:.375rem;padding:3px 6px;font-size:.6875rem;font-weight:600;line-height:1.3;overflow:hidden;cursor:pointer;border-left:3px solid;box-shadow:0 0 2px rgba(34,53,72,.15);transition:box-shadow 120ms,opacity 120ms;display:flex;flex-direction:column;justify-content:flex-start;min-height:14px}",
        ".pg .appt:hover{box-shadow:0 0 6px rgba(34,53,72,.25);opacity:.92}",
        ".pg .appt .appt-time{font-size:.5625rem;font-weight:400;opacity:.75;white-space:nowrap}",
        ".pg .appt .appt-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".yn-strip{display:flex;gap:.375rem}",
        ".yn-chip{padding:.25rem .75rem;border-radius:1rem;font-size:.75rem;font-weight:700;border:1.5px solid transparent;cursor:pointer;transition:all 100ms}",
        ".yn-chip.sel-y{background:#107e3e;border-color:#107e3e;color:#fff}",
        ".yn-chip.sel-n{background:#f2f2f2;border-color:#8c9ba5;color:#3d3d3d}",
        ".yn-chip.unsel{opacity:.35;background:#f2f2f2;border-color:transparent;color:#3d3d3d}",
        ".yn-section{border-top:1px solid #e0c8f8;margin-top:.75rem;padding-top:.75rem}",
        ".yn-invites-row{margin-top:.5rem;padding-top:.5rem;border-top:1px dashed #e0e0e0}",
        ".yn-invites-row.disabled{opacity:.25;pointer-events:none;user-select:none}",
        ".pg .appt.meeting{background:var(--appt-meeting-bg);border-left-color:var(--appt-meeting-border);color:var(--appt-meeting-text)}",
        ".pg .appt.session{background:var(--appt-session-bg);border-left-color:var(--appt-session-border);color:var(--appt-session-text)}",
        ".pg .appt.internal{background:var(--appt-internal-bg);border-left-color:var(--appt-internal-border);color:var(--appt-internal-text)}",
        ".pg .appt.other{background:var(--appt-other-bg);border-left-color:var(--appt-other-border);color:var(--appt-other-text)}",
        ".pg .appt.meeting_room{background:#f3e8ff;border-left-color:#8f3fbf;color:#3b0070}",
        ".pg .appt.expert_bar{background:#e8f4ff;border-left-color:#0070f2;color:#00244d}",
        ".pg .appt.other_location{background:#f2f2f2;border-left-color:#8c9ba5;color:#3d3d3d}",
        ".keynote-band{position:absolute;left:0;right:0;background:rgba(255,140,0,.18);border-top:2px solid #e76500;border-bottom:2px solid #e76500;z-index:12;display:flex;align-items:center;padding-left:60px;gap:.5rem;pointer-events:auto;cursor:default;box-sizing:border-box}",
        ".keynote-band-label{font-size:.75rem;font-weight:700;color:#4a2200;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}",
        ".keynote-band-del{background:none;border:none;cursor:pointer;font-size:.75rem;color:#aa4400;padding:0 6px;opacity:.7;line-height:1}",
        ".keynote-band-del:hover{opacity:1}",
        ".pg-legend{background:var(--sapBaseColor);border-top:1px solid var(--sapShell_BorderColor);padding:.375rem 1rem;display:flex;align-items:center;gap:1rem;font-size:.75rem;flex-shrink:0}",
        ".pg-legend .leg{display:flex;align-items:center;gap:5px;color:var(--sapContent_LabelColor)}",
        ".pg-legend .leg-dot{width:10px;height:10px;border-radius:.1875rem;flex-shrink:0}",
        ".pg-legend .leg-hint{margin-left:auto;color:#0070f2;font-size:.6875rem}",
        // Overlay + popover
        "#sapNowOverlay{position:fixed;inset:0;z-index:999;pointer-events:none}",
        "#sapNowOverlay.open{pointer-events:all}",
        "#sapNowPopover{position:fixed;background:var(--sapBaseColor);border:1px solid var(--sapShell_BorderColor);border-radius:.5rem;box-shadow:0 .5rem 1.5rem rgba(34,53,72,.22),0 .125rem .25rem rgba(34,53,72,.12);width:392px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);z-index:1000;display:none;flex-direction:column;overflow:hidden;animation:sapnow-pop-in 160ms cubic-bezier(0,0,.5,1)}",
        "#sapNowPopover.open{display:flex}",
        "@keyframes sapnow-pop-in{from{opacity:0;transform:scale(.95) translateY(-4px)}to{opacity:1;transform:none}}",
        "#sapNowPopover::before{content:'';position:absolute;width:12px;height:12px;background:var(--sapBaseColor);border:1px solid var(--sapShell_BorderColor);transform:rotate(45deg);z-index:-1}",
        "#sapNowPopover.arrow-top::before{top:-7px;border-bottom:none;border-right:none}",
        "#sapNowPopover.arrow-bottom::before{bottom:-7px;border-top:none;border-left:none}",
        ".pop-header{background:#f0f4f9;border-bottom:1px solid var(--sapShell_BorderColor);padding:.625rem .875rem;display:flex;align-items:center;justify-content:space-between}",
        ".pop-title{font-size:.875rem;font-weight:700;color:var(--sapTitleColor)}",
        ".pop-subtitle{font-size:.75rem;color:var(--sapContent_LabelColor);margin-top:1px}",
        ".pop-close{background:none;border:none;cursor:pointer;font-size:1.125rem;color:var(--sapContent_LabelColor);line-height:1;padding:2px 4px;border-radius:.25rem}",
        ".pop-close:hover{background:#e8e8e8}",
        ".pop-body{padding:.75rem .875rem;display:flex;flex-direction:column;gap:.625rem;overflow-y:auto;min-height:0}",
        ".pop-body>*,.pop-header,.pop-footer{flex-shrink:0}",
        ".pop-footer .sn-btn{padding:0 .625rem;white-space:nowrap}",
        ".pop-field{display:flex;flex-direction:column;gap:.25rem}",
        ".pop-label{font-size:.75rem;font-weight:600;color:var(--sapContent_LabelColor)}",
        ".pop-input{height:2.25rem;padding:0 .625rem;border:1px solid var(--sapButton_BorderColor);border-radius:.375rem;font-family:inherit;font-size:.8125rem;color:var(--sapTitleColor);background:#fff;transition:border-color 150ms,box-shadow 150ms}",
        ".pop-input:focus{outline:none;border-color:#0070f2;box-shadow:0 0 0 .125rem rgba(0,112,242,.2)}",
        ".pop-select{height:2.25rem;padding:0 .625rem;border:1px solid var(--sapButton_BorderColor);border-radius:.375rem;font-family:inherit;font-size:.8125rem;color:var(--sapTitleColor);background:#fff;cursor:pointer}",
        ".pop-row{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}",
        ".type-strip{display:flex;gap:.375rem;flex-wrap:wrap}",
        ".type-chip{padding:.25rem .625rem;border-radius:1rem;font-size:.75rem;font-weight:600;border:1.5px solid transparent;cursor:pointer;transition:all 120ms}",
        ".type-chip.meeting{background:var(--appt-meeting-bg);border-color:var(--appt-meeting-border);color:var(--appt-meeting-text)}",
        ".type-chip.session{background:var(--appt-session-bg);border-color:var(--appt-session-border);color:var(--appt-session-text)}",
        ".type-chip.internal{background:var(--appt-internal-bg);border-color:var(--appt-internal-border);color:var(--appt-internal-text)}",
        ".type-chip.other{background:var(--appt-other-bg);border-color:var(--appt-other-border);color:var(--appt-other-text)}",
        ".type-chip.meeting_room{background:#f3e8ff;border-color:#8f3fbf;color:#3b0070}",
        ".type-chip.expert_bar{background:#e8f4ff;border-color:#0070f2;color:#00244d}",
        ".type-chip.other_location{background:#f2f2f2;border-color:#8c9ba5;color:#3d3d3d}",
        ".type-chip:not(.selected){opacity:.45;border-color:transparent}",
        ".pop-footer{padding:.625rem .875rem;border-top:1px solid var(--sapShell_BorderColor);display:flex;justify-content:flex-end;gap:.5rem;background:#fafbfc}",
        ".sn-btn{padding:0 .875rem;height:2rem;border:1px solid var(--sapButton_BorderColor);border-radius:.5rem;background:var(--sapBaseColor);font-family:inherit;font-size:.8125rem;color:var(--sapButton_TextColor);cursor:pointer;transition:background 150ms}",
        ".sn-btn:hover{background:#f0f7ff}",
        ".sn-btn.primary{background:var(--sapButton_Emphasized_Background);color:#fff;border-color:var(--sapButton_Emphasized_Background);font-weight:600}",
        ".sn-btn.primary:hover{background:#0057d6}",
        ".sn-btn.danger{color:#aa0808;border-color:#e8b7b7}",
        ".sn-btn.danger:hover{background:#fff0f0}",
        ".pop-view-row{display:flex;gap:.5rem;align-items:baseline;padding:.25rem 0;border-bottom:1px solid #f0f0f0}",
        ".pop-view-row:last-child{border-bottom:none}",
        ".pop-view-key{font-size:.75rem;font-weight:600;color:var(--sapContent_LabelColor);min-width:70px}",
        ".pop-view-val{font-size:.8125rem;color:var(--sapTitleColor)}",
        ".pop-type-badge{display:inline-block;padding:.125rem .5rem;border-radius:1rem;font-size:.6875rem;font-weight:700}",
        "#sn-now-line{position:absolute;left:0;right:0;height:2px;background:#0070f2;pointer-events:none;z-index:15}",
        "#sn-now-line::before{content:'';position:absolute;left:0;top:-4px;width:8px;height:8px;border-radius:50%;background:#0070f2;transform:translateX(-50%)}",
        // Focus mode — expanded column header
        ".pg .th-person.focused{background:#0070f2;color:#fff;border-bottom-color:#004fb3}",
        ".pg .th-person.focused:hover{background:#0057d6}",
        // Focus mode — minimized column header
        ".pg .th-person.mini{writing-mode:vertical-rl;transform:rotate(180deg);font-size:.5625rem;font-weight:600;color:#aaa;background:#f5f6f7;padding:8px 2px;cursor:pointer;overflow:visible;white-space:nowrap;border-right:1px solid #e0e0e0}",
        ".pg .th-person.mini:hover{background:#e8f4ff;color:#0070f2}",
        // Focus mode — minimized cell
        ".pg .td-hour.mini-cell{background:#fafafa;cursor:pointer;overflow:hidden;padding-top:6px;vertical-align:top}",
        ".pg .td-hour.mini-cell:hover{background:#e8f4ff}",
        ".mini-dot{display:block;width:6px;height:6px;border-radius:50%;margin:2px auto}",
        // Focus bar chips
        ".pg-focus-bar{background:#fff;border-bottom:1px solid #e0e0e0;padding:5px 14px;display:flex;align-items:center;gap:6px;flex-shrink:0}",
        ".pg-focus-bar .fc-label{font-size:.6875rem;color:#6a6d70;margin-right:2px}",
        ".fc{padding:2px 10px;border-radius:1rem;font-size:.625rem;font-weight:600;cursor:pointer;border:1.5px solid transparent;user-select:none;transition:all 100ms}",
        ".fc.fc-all{background:#f0f4f9;border-color:#bcc3ca;color:#354a5e}",
        ".fc.fc-all.fc-on{background:#354a5e;color:#fff;border-color:#354a5e}",
        ".fc.g-sse{background:#e8eeff;border-color:#002a86;color:#002a86}.fc.g-sse.fc-on{background:#002a86;color:#fff}",
        ".fc.g-sde{background:#e0f0ff;border-color:#0057a8;color:#0057a8}.fc.g-sde.fc-on{background:#0057a8;color:#fff}",
        ".fc.g-sol{background:#e6f5ec;border-color:#107e3e;color:#107e3e}.fc.g-sol.fc-on{background:#107e3e;color:#fff}",
        ".fc.g-csm{background:#fff3e0;border-color:#c57600;color:#c57600}.fc.g-csm.fc-on{background:#c57600;color:#fff}",
        ".fc.g-exec{background:#eef1f3;border-color:#354a5e;color:#354a5e}.fc.g-exec.fc-on{background:#354a5e;color:#fff}",
        ".fc-badge{background:#0070f2;color:#fff;font-size:.5625rem;font-weight:700;border-radius:1rem;padding:1px 7px;margin-left:2px}",
        // Meeting Room full dialog
        "#snMRDialog{position:fixed;inset:0;z-index:2000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45)}",
        "#snMRDialog.open{display:flex}",
        "#snMRBox{background:#fff;border-radius:.75rem;box-shadow:0 1rem 3rem rgba(0,0,0,.3);width:600px;max-width:96vw;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;animation:sapnow-pop-in 180ms cubic-bezier(0,0,.5,1)}",
        "#snMRBox .mr-header{background:#f3e8ff;border-bottom:1px solid #d0a8f0;padding:.75rem 1rem;display:flex;align-items:center;justify-content:space-between}",
        "#snMRBox .mr-header-title{font-size:.9375rem;font-weight:700;color:#3b0070}",
        "#snMRBox .mr-header-sub{font-size:.75rem;color:#6a2fa0;margin-top:1px}",
        "#snMRBox .mr-body{padding:1rem;overflow-y:auto;display:flex;flex-direction:column;gap:.875rem;flex:1}",
        "#snMRBox .mr-footer{padding:.75rem 1rem;border-top:1px solid #e8e8e8;display:flex;justify-content:flex-end;gap:.5rem;background:#fafbfc}",
        "#snMRBox .mr-section-title{font-size:.75rem;font-weight:700;color:#3b0070;text-transform:uppercase;letter-spacing:.05em;margin-bottom:.25rem;border-bottom:1px solid #e0c8f8;padding-bottom:.25rem}",
        "#snMRBox .mr-row{display:grid;grid-template-columns:1fr 1fr;gap:.75rem}",
        ".mr-error{border-color:#e00!important;box-shadow:0 0 0 .125rem rgba(220,0,0,.15)!important}",
        ".mr-error-msg{font-size:.6875rem;color:#cc0000;margin-top:.125rem}",
        // Participant tags
        ".mr-tags{display:flex;flex-wrap:wrap;gap:.375rem;min-height:2rem;padding:.375rem .5rem;border:1px solid var(--sapButton_BorderColor);border-radius:.375rem;cursor:text;align-items:flex-start}",
        ".mr-tags:focus-within{border-color:#0070f2;box-shadow:0 0 0 .125rem rgba(0,112,242,.2)}",
        ".mr-tag{display:flex;align-items:center;gap:.25rem;background:#e8f4ff;border:1px solid #b0d0f8;border-radius:1rem;padding:.125rem .5rem;font-size:.75rem;color:#00244d;white-space:nowrap}",
        ".mr-tag.client{background:#fff0e8;border-color:#f8b090;color:#4a1500}",
        ".mr-tag .mr-tag-del{background:none;border:none;cursor:pointer;font-size:.75rem;color:inherit;opacity:.6;padding:0;line-height:1;margin-left:.125rem}",
        ".mr-tag .mr-tag-del:hover{opacity:1}",
        ".mr-tag-input{border:none;outline:none;font-size:.8125rem;flex:1;min-width:80px;font-family:inherit;padding:.125rem 0}",
        // Autocomplete dropdown
        ".mr-ac-wrap{position:relative}",
        ".mr-ac-drop{position:fixed;background:#fff;border:1px solid var(--sapShell_BorderColor);border-radius:.375rem;box-shadow:0 .25rem .75rem rgba(0,0,0,.15);z-index:3000;max-height:200px;overflow-y:auto;display:none;width:220px}",
        ".mr-ac-drop.open{display:block}",
        ".mr-ac-group{padding:.25rem .625rem .125rem;font-size:.6875rem;font-weight:700;color:#6a6d70;text-transform:uppercase;letter-spacing:.04em;background:#f7f8f9;border-bottom:1px solid #eee}",
        ".mr-ac-item{padding:.375rem .625rem;font-size:.8125rem;cursor:pointer;color:var(--sapTitleColor)}",
        ".mr-ac-item:hover,.mr-ac-item.focused{background:#e8f4ff}",
        // Message strip
        ".mr-msg-strip{background:#fff3cd;border:1px solid #ffc107;border-radius:.375rem;padding:.5rem .75rem;font-size:.8125rem;color:#665200;display:none}",
        ".mr-msg-strip.visible{display:block}",
        "#sn-toast-stack{position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;flex-direction:column-reverse;gap:.5rem;pointer-events:none}",
        ".sn-toast{display:flex;align-items:flex-start;gap:.625rem;background:#fff;border:1px solid #d9d9d9;border-left:4px solid #d9d9d9;border-radius:.5rem;box-shadow:0 .25rem 1rem rgba(0,0,0,.15);padding:.625rem .875rem;min-width:260px;max-width:360px;font-family:'72',Arial,sans-serif;font-size:.8125rem;color:#131e29;pointer-events:all;animation:sn-toast-in 200ms cubic-bezier(0,.5,.5,1)}",
        ".sn-toast.error{border-left-color:#bb0000}.sn-toast.warning{border-left-color:#e76500}.sn-toast.success{border-left-color:#107e3e}",
        ".sn-toast-icon{font-size:1rem;line-height:1.3;flex-shrink:0}",
        ".sn-toast.error .sn-toast-icon{color:#bb0000}.sn-toast.warning .sn-toast-icon{color:#e76500}.sn-toast.success .sn-toast-icon{color:#107e3e}",
        ".sn-toast-msg{flex:1;line-height:1.4}",
        ".sn-toast-close{background:none;border:none;cursor:pointer;color:#8c9ba5;font-size:.875rem;line-height:1;padding:0;flex-shrink:0}.sn-toast-close:hover{color:#131e29}",
        "@keyframes sn-toast-in{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}",
        "#snPopErrStrip{display:none;background:#fff1f1;border:1px solid #e8b7b7;border-radius:.375rem;padding:.375rem .75rem;font-size:.8125rem;color:#bb0000;margin-bottom:.25rem}",
        "#snPopErrStrip.visible{display:block}",
        ".post-section{border-top:2px solid #f0f0f0;margin-top:.625rem;padding-top:.625rem}",
        ".post-status-strip{display:flex;gap:.375rem;flex-wrap:wrap}",
        ".post-chip{padding:.25rem .75rem;border-radius:1rem;font-size:.6875rem;font-weight:600;border:1.5px solid #bcc3ca;background:#f5f5f5;color:#6a6d70;cursor:pointer;transition:all 100ms;white-space:nowrap}",
        ".post-chip.selected{border-color:#354a5e;background:#354a5e;color:#fff}",
        ".post-chip.chip-happened.selected{background:#107e3e;border-color:#107e3e;color:#fff}",
        ".post-chip.chip-cancelled.selected{background:#bb0000;border-color:#bb0000;color:#fff}",
        ".post-chip.chip-noshow.selected{background:#e76500;border-color:#e76500;color:#fff}",
        ".post-chip.chip-rescheduled.selected{background:#0070f2;border-color:#0070f2;color:#fff}",
        "#sapnow-mobile{display:none;flex-direction:column;height:100%;font-family:'72',Arial,sans-serif}",
        "@media(max-width:768px){#sapnow-grid-outer{display:none!important}#sapnow-mobile{display:flex!important}#sapNowPopover{width:calc(100vw - 16px)!important;left:8px!important}}",
        ".mob-bar{background:#fff;border-bottom:1px solid #e0e0e0;padding:.5rem .75rem;display:flex;align-items:center;gap:.5rem;flex-shrink:0;flex-wrap:wrap}",
        ".mob-person-tag{display:flex;align-items:center;gap:.25rem;background:#0070f2;color:#fff;border-radius:1rem;padding:.25rem .625rem;font-size:.75rem;font-weight:600}",
        ".mob-person-tag .mob-rm{background:none;border:none;color:#fff;cursor:pointer;font-size:.75rem;padding:0;opacity:.8;line-height:1}",
        ".mob-add-btn{padding:.25rem .625rem;border:1.5px dashed #bcc3ca;border-radius:1rem;font-size:.75rem;color:#0070f2;background:#fff;cursor:pointer}",
        ".mob-list{overflow-y:auto;flex:1;padding:.5rem .75rem;display:flex;flex-direction:column;gap:.5rem}",
        ".mob-time-label{font-size:.6875rem;font-weight:700;color:#6a6d70;margin-top:.5rem;margin-bottom:.125rem}",
        ".mob-card{background:#fff;border-radius:.5rem;border-left:4px solid #ccc;padding:.625rem .75rem;box-shadow:0 1px 3px rgba(0,0,0,.08);display:flex;flex-direction:column;gap:.25rem;cursor:pointer}",
        ".mob-card:active{opacity:.85}",
        ".mob-card-title{font-size:.875rem;font-weight:600;color:#131e29}",
        ".mob-card-sub{font-size:.75rem;color:#6a6d70}",
        ".mob-card-status{font-size:.625rem;font-weight:700;padding:.125rem .5rem;border-radius:1rem;align-self:flex-start;background:#f5f5f5;color:#6a6d70}",
        ".mob-card-status.happened{background:#eafae9;color:#107e3e}",
        ".mob-card-status.cancelled{background:#fff0f0;color:#bb0000}",
        ".mob-card-status.no_show{background:#fff3e0;color:#e76500}",
        ".mob-card-status.rescheduled{background:#e8f4ff;color:#0070f2}",
        ".mob-fab{position:fixed;bottom:20px;right:20px;width:52px;height:52px;border-radius:50%;background:#0070f2;color:#fff;border:none;font-size:1.5rem;box-shadow:0 3px 10px rgba(0,112,242,.4);cursor:pointer;z-index:100;display:none;align-items:center;justify-content:center}",
        "@media(max-width:768px){.mob-fab{display:flex}}",
        "</style>"
    ].join("\n");

    function _calcEndTime(startVal, deltaMin) {
        var sm = toMin(startVal);
        var em = sm + deltaMin;
        return fmt2(Math.floor(em / 60)) + ":" + fmt2(em % 60);
    }

    return Controller.extend("sapnow.controller.Pessoas", {

        formatter: formatter,

        onInit: function() {},

        _focusedPeople: null,
        _mobilePersonIds: [],

        onAfterRendering: function() {
            if (this._initialRenderDone) return;
            this._initialRenderDone = true;
            var savedZoom = parseInt(localStorage.getItem("sapnow_zoom") || "100");
            this._zoom = savedZoom;
            var savedFocus = localStorage.getItem("sapnow_focus");
            this._focusedPeople = savedFocus ? new Set(JSON.parse(savedFocus)) : null;
            var oAgenda = this.getOwnerComponent().getModel("agenda");
            if (oAgenda && (oAgenda.getProperty("/people") || []).length > 0) {
                this._renderGrid(oAgenda, savedZoom);
            }
        },

        _isExpanded: function(personName) {
            return !this._focusedPeople || this._focusedPeople.has(personName);
        },

        _saveFocus: function() {
            if (!this._focusedPeople) {
                localStorage.removeItem("sapnow_focus");
            } else {
                localStorage.setItem("sapnow_focus", JSON.stringify([...this._focusedPeople]));
            }
        },

        onNewAppointmentFromToolbar: function(oModel) {
            this._ensurePopoverDOM();
            this._openCreatePopoverFree(oModel);
        },

        onNewKeynoteFromToolbar: function(oModel) {
            this._openKeynoteDialog(oModel);
        },

        _openCreatePopoverFree: function(oModel) {
            var that = this;
            var day = oModel.getProperty("/currentDay") || 1;
            this._pendingCreate = { slot: "09:00", personId: null, personName: "", day: day };
            this._popSapTags = [];

            this._ensurePopoverDOM();
            this._buildCascadePopover(null, "09:00", null, "", oModel);

            var pop = document.getElementById("sapNowPopover");
            var overlay = document.getElementById("sapNowOverlay");
            pop.style.left = Math.max(8, window.innerWidth / 2 - 160) + "px";
            pop.style.top  = Math.max(8, window.innerHeight / 2 - 200) + "px";
            pop.className  = "popover open";
            overlay.classList.add("open");
        },

        _renderGrid: function(oModel, zoom) {
            var oHtml = this.byId("htmlGrid");
            if (!oHtml) return;
            zoom = zoom || this._zoom || 100;
            this._zoom = zoom;
            this._oModel = oModel;

            var people = oModel.getProperty("/people") || [];
            var appointments = oModel.getProperty("/appointments") || [];
            var keynotes = oModel.getProperty("/keynotes") || [];
            if (!people.length) return;

            var html = CSS + this._buildTable(people, appointments, zoom);

            var domRef = oHtml.getDomRef();
            if (domRef) {
                domRef.innerHTML = html;
                var oldWrap = document.getElementById("sapnow-grid-wrap");
                if (oldWrap) oldWrap._snClickBound = false;
                this._ensurePopoverDOM();
                this._attachGridClicks(oModel);
                this._attachFocusClicks(oModel);
                this._startNowLineTicker(oModel);
                this._renderMobileView(oModel);
                var that = this;
                var kn = keynotes, z = zoom, m = oModel;
                requestAnimationFrame(function() {
                    that._renderKeynoteBands(kn, z, m);
                });
            } else {
                oHtml.setContent(html);
                oHtml.invalidate();
                var that = this;
                setTimeout(function() {
                    that._ensurePopoverDOM();
                    that._attachGridClicks(oModel);
                    that._attachFocusClicks(oModel);
                    that._startNowLineTicker(oModel);
                    that._renderMobileView(oModel);
                    that._renderKeynoteBands(keynotes, zoom, oModel);
                }, 50);
            }
        },

        // ── Grid builder (proportional positioning) ──

        _buildTable: function(people, appointments, zoom) {
            zoom = zoom || 100;
            var colW    = Math.round(130 * zoom / 100);
            var hourH   = Math.round(72  * zoom / 100);
            var colWMini = 26;
            var TIME_W  = 52;
            var that = this;

            var groups = SAP_PARTICIPANTS.map(function(sp) {
                var meta = GROUP_META.find(function(gm) { return gm.name === sp.group; });
                var cls  = meta ? meta.cls : "other";
                var groupPeople = sp.members
                    .map(function(memberName) {
                        return people.find(function(p) { return p.name === memberName; });
                    })
                    .filter(function(p) { return !!p; });
                return { name: sp.group, cls: cls, people: groupPeople };
            }).filter(function(g) { return g.people.length > 0; });

            var allPeople = [];
            groups.forEach(function(g) { g.people.forEach(function(p) { allPeople.push(p); }); });

            var groupEnds = new Set();
            var idx = 0;
            groups.forEach(function(g, gi) {
                idx += g.people.length;
                if (gi < groups.length - 1) groupEnds.add(idx - 1);
            });

            // Build per-person appointment list for single-div rendering (no hour clipping)
            // apptsByFirstHour[personId][hourIndex] = [{ appt, topPx, heightPx, lane, totalLanes }]
            // We render each appointment exactly once in its first hour cell.
            var apptsByFirstHour = {};
            allPeople.forEach(function(p) {
                apptsByFirstHour[p.id] = {};
                for (var i = 0; i < HOURS.length; i++) apptsByFirstHour[p.id][i] = [];
            });

            // For overlap (lane) detection we still need to know which appointments overlap per hour
            // Build overlap groups per person per hour (for lane assignment)
            var apptsByHour = {};
            allPeople.forEach(function(p) {
                apptsByHour[p.id] = {};
                for (var i = 0; i < HOURS.length; i++) apptsByHour[p.id][i] = [];
            });

            appointments.forEach(function(a) {
                var startMin = toMin(a.start_time);
                var endMin   = toMin(a.end_time);
                if (!startMin || endMin <= startMin) return;
                var firstHi = -1;
                for (var hi = 0; hi < HOURS.length; hi++) {
                    var rowStartMin = (GRID_START_H + hi) * 60;
                    var rowEndMin   = rowStartMin + 60;
                    if (startMin >= rowEndMin || endMin <= rowStartMin) continue;
                    // Track overlap for lane assignment
                    apptsByHour[a.person_id][hi].push(a.id);
                    if (firstHi === -1) firstHi = hi;
                }
                if (firstHi === -1) return;
                var topPx    = Math.round(((startMin - (GRID_START_H + firstHi) * 60) / 60) * hourH);
                var heightPx = Math.max(14, Math.round((endMin - startMin) / 60 * hourH) - 2);
                if (apptsByFirstHour[a.person_id]) {
                    apptsByFirstHour[a.person_id][firstHi].push({ appt: a, topPx: topPx, heightPx: heightPx });
                }
            });

            // Lane assignment: per person per hour, assign lanes to appointments that overlap
            // We work on apptsByFirstHour items but detect overlaps across the full time span
            Object.keys(apptsByFirstHour).forEach(function(pid) {
                Object.keys(apptsByFirstHour[pid]).forEach(function(hi) {
                    var items = apptsByFirstHour[pid][hi];
                    if (!items.length) return;
                    if (items.length === 1) { items[0].lane = 0; items[0].totalLanes = 1; return; }
                    // Sort by start time
                    items.sort(function(a, b) { return toMin(a.appt.start_time) - toMin(b.appt.start_time); });
                    // Greedy lane assignment based on actual time overlap
                    var laneEnds = []; // laneEnds[i] = endMin of last item placed in lane i
                    items.forEach(function(item) {
                        var startMin = toMin(item.appt.start_time);
                        var endMin   = toMin(item.appt.end_time);
                        var placed = false;
                        for (var li = 0; li < laneEnds.length; li++) {
                            if (startMin >= laneEnds[li]) {
                                item.lane = li; laneEnds[li] = endMin; placed = true; break;
                            }
                        }
                        if (!placed) { item.lane = laneEnds.length; laneEnds.push(endMin); }
                    });
                    var totalLanes = laneEnds.length;
                    items.forEach(function(it) { it.totalLanes = totalLanes; });
                });
            });

            var html = [];
            var tableW = TIME_W + allPeople.reduce(function(sum, p) {
                return sum + (that._isExpanded(p.name) ? colW : colWMini);
            }, 0);
            html.push(this._buildFocusBar(groups));
            html.push("<div id='sapnow-grid-wrap' style='position:relative'><table class='pg' style='width:" + tableW + "px'>");
            html.push("<colgroup><col style='width:" + TIME_W + "px'>");
            allPeople.forEach(function(p) { html.push("<col style='width:" + (that._isExpanded(p.name) ? colW : colWMini) + "px'>"); });
            html.push("</colgroup><thead>");

            html.push("<tr><th class='th-group-empty' style='width:" + TIME_W + "px'></th>");
            groups.forEach(function(g) {
                html.push("<th class='th-group " + g.cls + "' colspan='" + g.people.length + "'>" + g.name + "</th>");
            });
            html.push("</tr>");

            html.push("<tr><th class='th-person-empty'></th>");
            allPeople.forEach(function(p, i) {
                var isExp = that._isExpanded(p.name);
                var cls = "th-person" + (groupEnds.has(i) ? " last-in-group" : "");
                if (isExp) {
                    cls += " focused";
                    html.push("<th class='" + cls + "' data-fperson='" + _esc(p.name) + "' title='Clique para minimizar'>" + p.name + "</th>");
                } else {
                    cls += " mini";
                    var firstName = p.name.split(" ")[0];
                    html.push("<th class='" + cls + "' data-fperson='" + _esc(p.name) + "' title='Expandir: " + p.name + "'>" + firstName + "</th>");
                }
            });
            html.push("</tr></thead><tbody>");

            HOURS.forEach(function(hour, hi) {
                html.push("<tr>");
                html.push("<td class='td-time' style='height:" + hourH + "px'>" + hour + "</td>");

                allPeople.forEach(function(p, pi) {
                    var isExp = that._isExpanded(p.name);
                    if (!isExp) {
                        var miniAppts = (apptsByFirstHour[p.id] || {})[hi] || [];
                        var dots = miniAppts.map(function(item) {
                            var a = item.appt;
                            var colors = { meeting: "#256f3a", session: "#e76500", internal: "#0070f2", other: "#8c9ba5", meeting_room: "#8f3fbf", expert_bar: "#0070f2", other_location: "#8c9ba5" };
                            var col = (a.meeting_type === "meeting_room")   ? colors.meeting_room
                                    : (a.meeting_type === "expert_bar")     ? colors.expert_bar
                                    : (a.meeting_type === "other_location") ? colors.other_location
                                    : (colors[a.type] || "#aaa");
                            return "<span class='mini-dot' style='background:" + col + "'></span>";
                        }).join("");
                        html.push("<td class='td-hour mini-cell" + (groupEnds.has(pi) ? " last-in-group" : "") +
                            "' style='height:" + hourH + "px' data-fperson='" + _esc(p.name) + "'>" + dots + "</td>");
                        return;
                    }
                    var cellCls = "td-hour" + (groupEnds.has(pi) ? " last-in-group" : "");
                    var appts = (apptsByFirstHour[p.id] || {})[hi] || [];
                    var hasAnyAppt = appts.length > 0;
                    var hh = GRID_START_H + hi;
                    html.push("<td class='" + cellCls + "' style='height:" + hourH + "px;overflow:visible'" +
                        " data-slot='" + fmt2(hh) + ":00'" +
                        " data-pid='" + p.id + "'" +
                        " data-pname='" + p.name.replace(/'/g, "&#39;") + "'>");

                    if (!hasAnyAppt) {
                        html.push("<div class='new-hint'><span>+ novo</span></div>");
                    }

                    appts.forEach(function(item) {
                        var a = item.appt;
                        var typeCls    = (a.meeting_type === "meeting_room")   ? "meeting_room"
                                       : (a.meeting_type === "expert_bar")     ? "expert_bar"
                                       : (a.meeting_type === "other_location") ? "other_location"
                                       : (a.type || "other");
                        var totalLanes = item.totalLanes || 1;
                        var lane       = item.lane || 0;
                        var pctW       = 100 / totalLanes;
                        var pctL       = lane * pctW;
                        var leftStyle  = "left:calc(" + pctL + "% + 2px)";
                        var rightStyle = "right:calc(" + (100 - pctL - pctW) + "% + 2px)";
                        var startStr   = a.start_time ? a.start_time.substring(0, 5) : "";
                        var endStr     = a.end_time   ? a.end_time.substring(0, 5)   : "";
                        html.push("<div class='appt " + typeCls + "' style='top:" + item.topPx + "px;height:" + item.heightPx + "px;" + leftStyle + ";" + rightStyle + ";z-index:5' data-appt-id='" + a.id + "'>");
                        if (item.heightPx > 20) {
                            html.push("<span class='appt-time'>" + startStr + " – " + endStr + "</span>");
                        }
                        html.push("<span class='appt-title'>" + (a.title || "") + "</span></div>");
                    });

                    html.push("</td>");
                });
                html.push("</tr>");
            });

            html.push("</tbody></table></div>");
            html.push("<div class='pg-legend'>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#eafae9;border:1.5px solid #256f3a'></span>Meeting</span>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#fef7e0;border:1.5px solid #e76500'></span>Sessão</span>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#e8f4ff;border:1.5px solid #0070f2'></span>Interno</span>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#f2f2f2;border:1.5px solid #8c9ba5'></span>Outro</span>");
            html.push("<span class='leg'><span class='leg-dot' style='background:#f3e8ff;border:1.5px solid #8f3fbf'></span>Meeting Room</span>");
            html.push("<span class='leg-hint'>✶ célula vazia → criar &nbsp;·&nbsp; bloco → ver / editar</span>");
            html.push("</div>");

            return "<div id='sapnow-grid-outer'>" + html.join("") + "</div>";
        },

        _renderMobileView: function(oModel) {
            var existing = document.getElementById("sapnow-mobile");
            if (existing) existing.remove();
            var fabExisting = document.getElementById("snMobFab");
            if (fabExisting) fabExisting.remove();

            var people       = oModel.getProperty("/people") || [];
            var appointments = oModel.getProperty("/appointments") || [];
            var that = this;

            if (!this._mobilePersonIds.length && people.length) {
                this._mobilePersonIds = [people[0].id];
            }

            var seen = {};
            var myAppts = appointments.filter(function(a) {
                if (seen[a.id]) return false;
                if (that._mobilePersonIds.indexOf(a.person_id) === -1) return false;
                seen[a.id] = true;
                return true;
            }).sort(function(a, b) { return toMin(a.start_time) - toMin(b.start_time); });

            var tagsHtml = this._mobilePersonIds.map(function(pid) {
                var p = people.find(function(x) { return x.id === pid; });
                if (!p) return "";
                return "<span class='mob-person-tag'>" + _esc(p.name) +
                    "<button class='mob-rm' data-pid='" + pid + "'>✕</button></span>";
            }).join("");

            var addOptions = people
                .filter(function(p) { return that._mobilePersonIds.indexOf(p.id) === -1; })
                .map(function(p) { return "<option value='" + p.id + "'>" + _esc(p.name) + "</option>"; })
                .join("");

            var STATUS_LABELS = {
                pending: "Pendente", happened: "Aconteceu", cancelled: "Cancelada",
                no_show: "No-show", rescheduled: "Reagendada"
            };
            var cardsHtml = "";
            var lastHour = "";
            myAppts.forEach(function(a) {
                var hourLabel = (a.start_time || "").substring(0, 2) + ":00";
                if (hourLabel !== lastHour) {
                    cardsHtml += "<div class='mob-time-label'>" + hourLabel + "</div>";
                    lastHour = hourLabel;
                }
                var tc = TYPE_COLORS[a.meeting_type === "meeting_room"   ? "meeting_room"
                                   : a.meeting_type === "expert_bar"     ? "expert_bar"
                                   : a.meeting_type === "other_location" ? "other_location"
                                   : a.type] || TYPE_COLORS.other;
                var ps = a.post_status || "pending";
                var persName = (people.find(function(p) { return p.id === a.person_id; }) || {}).name || "";
                var sub = (a.start_time || "").substring(0, 5) + " – " + (a.end_time || "").substring(0, 5) +
                    (persName ? " · " + persName : "") +
                    (a.location ? " · " + a.location : "");
                cardsHtml += [
                    "<div class='mob-card' style='border-left-color:" + tc.border + "'" +
                        " data-appt-id='" + a.id + "'>",
                    "  <div class='mob-card-title'>" + _esc(a.title || "") + "</div>",
                    "  <div class='mob-card-sub'>" + _esc(sub) + "</div>",
                    ps !== "pending" ? "<span class='mob-card-status " + ps + "'>" + _esc(STATUS_LABELS[ps] || ps) + "</span>" : "",
                    "</div>"
                ].join("");
            });

            if (!myAppts.length) {
                cardsHtml = "<div style='text-align:center;padding:2rem;color:#8c9ba5;font-size:.875rem'>Nenhum compromisso</div>";
            }

            var outer = document.getElementById("sapnow-grid-outer");
            if (!outer) return;

            var mobileDiv = document.createElement("div");
            mobileDiv.id = "sapnow-mobile";
            mobileDiv.innerHTML = [
                "<div class='mob-bar'>",
                tagsHtml,
                addOptions ? "<select id='snMobAddPerson' style='border:1.5px dashed #bcc3ca;border-radius:1rem;padding:.25rem .625rem;font-size:.75rem;color:#0070f2;background:#fff;cursor:pointer'><option value=''>+ Pessoa</option>" + addOptions + "</select>" : "",
                "</div>",
                "<div class='mob-list'>" + cardsHtml + "</div>"
            ].join("");
            outer.parentNode.insertBefore(mobileDiv, outer.nextSibling);

            var fab = document.createElement("button");
            fab.id = "snMobFab";
            fab.className = "mob-fab";
            fab.textContent = "+";
            document.body.appendChild(fab);

            mobileDiv.querySelectorAll(".mob-rm").forEach(function(btn) {
                btn.addEventListener("click", function(e) {
                    e.stopPropagation();
                    var pid = parseInt(btn.dataset.pid);
                    that._mobilePersonIds = that._mobilePersonIds.filter(function(id) { return id !== pid; });
                    that._renderMobileView(oModel);
                });
            });

            var addSel = document.getElementById("snMobAddPerson");
            if (addSel) {
                addSel.addEventListener("change", function() {
                    var pid = parseInt(addSel.value);
                    if (pid && that._mobilePersonIds.indexOf(pid) === -1) {
                        that._mobilePersonIds.push(pid);
                        that._renderMobileView(oModel);
                    }
                    addSel.value = "";
                });
            }

            mobileDiv.querySelectorAll(".mob-card[data-appt-id]").forEach(function(card) {
                card.addEventListener("click", function() {
                    that._openViewPopover(card, parseInt(card.dataset.apptId), oModel);
                });
            });

            fab.addEventListener("click", function() {
                that._ensurePopoverDOM();
                that._openCreatePopoverFree(oModel);
            });
        },

        _buildFocusBar: function(groups) {
            var allFocused = !this._focusedPeople;
            var html = ["<div class='pg-focus-bar'>",
                "<span class='fc-label'>Foco:</span>",
                "<span class='fc fc-all" + (allFocused ? " fc-on" : "") + "' data-fg='all'>Todos</span>"];

            var GROUP_CLS = { "SSE": "g-sse", "SDE": "g-sde", "Solution Adv.": "g-sol", "CSM": "g-csm", "Exec. Sponsors": "g-exec" };

            groups.forEach(function(g) {
                var cls = GROUP_CLS[g.name] || "g-exec";
                var allIn = g.people.every(function(p) {
                    return !this._focusedPeople || this._focusedPeople.has(p.name);
                }.bind(this));
                var noneOther = !this._focusedPeople ? false :
                    groups.filter(function(og) { return og.name !== g.name; })
                          .every(function(og) { return og.people.every(function(p) { return !this._focusedPeople.has(p.name); }.bind(this)); }.bind(this));
                var isOn = !allFocused && allIn && noneOther;
                html.push("<span class='fc " + cls + (isOn ? " fc-on" : "") + "' data-fg='" + _esc(g.name) + "'>" + g.name + "</span>");
            }.bind(this));

            if (!allFocused && this._focusedPeople) {
                html.push("<span class='fc-badge'>" + this._focusedPeople.size + " visíveis</span>");
            }
            html.push("</div>");
            return html.join("");
        },

        _attachFocusClicks: function(oModel) {
            var that = this;
            var allPeople = oModel.getProperty("/people") || [];

            document.querySelectorAll(".pg-focus-bar .fc[data-fg]").forEach(function(chip) {
                chip.addEventListener("click", function() {
                    var fg = chip.dataset.fg;
                    if (fg === "all") {
                        that._focusedPeople = null;
                    } else {
                        var groupDef = SAP_PARTICIPANTS.find(function(g) { return g.group === fg; });
                        var names = groupDef ? groupDef.members : [];
                        var currentNames = names.filter(function(n) {
                            return allPeople.some(function(p) { return p.name === n; });
                        });
                        var alreadyOnly = that._focusedPeople &&
                            that._focusedPeople.size === currentNames.length &&
                            currentNames.every(function(n) { return that._focusedPeople.has(n); });
                        that._focusedPeople = alreadyOnly ? null : new Set(currentNames);
                    }
                    that._saveFocus();
                    that._renderGrid(oModel, that._zoom);
                });
            });

            document.querySelectorAll(".th-person[data-fperson]").forEach(function(th) {
                th.addEventListener("click", function(e) {
                    e.stopPropagation();
                    var name = th.dataset.fperson;
                    var allExp = !that._focusedPeople;
                    if (allExp) {
                        that._focusedPeople = new Set([name]);
                    } else if (that._focusedPeople.has(name)) {
                        if (that._focusedPeople.size === 1) {
                            that._focusedPeople = null;
                        } else {
                            that._focusedPeople.delete(name);
                        }
                    } else {
                        that._focusedPeople.add(name);
                    }
                    that._saveFocus();
                    that._renderGrid(oModel, that._zoom);
                });
            });

            document.querySelectorAll(".td-hour.mini-cell[data-fperson]").forEach(function(td) {
                td.addEventListener("click", function(e) {
                    e.stopPropagation();
                    var name = td.dataset.fperson;
                    if (name && that._focusedPeople && !that._focusedPeople.has(name)) {
                        that._focusedPeople.add(name);
                        that._saveFocus();
                        that._renderGrid(oModel, that._zoom);
                    }
                });
            });
        },

        _showToast: function(message, type) {
            var icons = { error: "✕", warning: "⚠", success: "✓" };
            var stack = document.getElementById("sn-toast-stack");
            if (!stack) {
                stack = document.createElement("div");
                stack.id = "sn-toast-stack";
                document.body.appendChild(stack);
            }
            var toast = document.createElement("div");
            toast.className = "sn-toast " + (type || "error");
            toast.innerHTML =
                "<span class='sn-toast-icon'>" + (icons[type] || "✕") + "</span>" +
                "<span class='sn-toast-msg'>" + message + "</span>" +
                "<button class='sn-toast-close' title='Fechar'>✕</button>";
            toast.querySelector(".sn-toast-close").addEventListener("click", function() { toast.remove(); });
            stack.appendChild(toast);
            setTimeout(function() { toast.remove(); }, 5000);
        },

        _showPopoverError: function(msg) {
            var el = document.getElementById("snPopErrStrip");
            if (el) { el.textContent = msg; el.classList.add("visible"); }
        },
        _clearPopoverError: function() {
            var el = document.getElementById("snPopErrStrip");
            if (el) { el.textContent = ""; el.classList.remove("visible"); }
        },

        // ── Popover DOM ──

        _ensurePopoverDOM: function() {
            if (document.getElementById("sapNowPopover")) return;
            var that = this;

            var overlay = document.createElement("div");
            overlay.id = "sapNowOverlay";
            overlay.addEventListener("click", function() { that._closePopover(); });
            document.body.appendChild(overlay);

            var pop = document.createElement("div");
            pop.id = "sapNowPopover";
            pop.innerHTML = [
                "<div class='pop-header'>",
                "  <div><div class='pop-title' id='snPopTitle'></div><div class='pop-subtitle' id='snPopSub'></div></div>",
                "  <button class='pop-close' id='snPopClose'>✕</button>",
                "</div>",
                "<div class='pop-body' id='snPopBody'><div id='snPopErrStrip'></div></div>",
                "<div class='pop-footer' id='snPopFooter'></div>"
            ].join("");
            document.body.appendChild(pop);
            // O conteúdo cresce conforme o tipo escolhido: reposiciona para caber na tela
            var reposition = function() { that._placePopover(); };
            if (window.ResizeObserver) new ResizeObserver(reposition).observe(pop);
            window.addEventListener("resize", reposition);

            document.getElementById("snPopClose").addEventListener("click", function() { that._closePopover(); });
        },

        _attachGridClicks: function(oModel) {
            var that = this;
            var wrap = document.getElementById("sapnow-grid-wrap");
            if (!wrap || wrap._snClickBound) return;
            wrap._snClickBound = true;

            wrap.addEventListener("click", function(e) {
                var apptEl = e.target.closest("[data-appt-id]");
                if (apptEl) {
                    e.stopPropagation();
                    that._openViewPopover(apptEl, parseInt(apptEl.dataset.apptId), oModel);
                    return;
                }
                var slotEl = e.target.closest("[data-slot]");
                if (slotEl) {
                    e.stopPropagation();
                    // Calculate clicked time within the hour cell (snap to 5min)
                    var rect = slotEl.getBoundingClientRect();
                    var relY = Math.max(0, e.clientY - rect.top);
                    var fracMin = Math.round((relY / rect.height) * 60 / 5) * 5;
                    fracMin = Math.min(fracMin, 55);
                    var baseHour = parseInt(slotEl.dataset.slot.split(":")[0]);
                    var clickedMin = baseHour * 60 + fracMin;
                    var clickedSlot = fmt2(Math.floor(clickedMin / 60)) + ":" + fmt2(clickedMin % 60);
                    that._openCreatePopover(slotEl, clickedSlot, slotEl.dataset.pid, slotEl.dataset.pname, oModel);
                }
            });
        },

        _openPopoverAt: function(anchorEl) {
            this._popAnchorRect = anchorEl.getBoundingClientRect();
            document.getElementById("sapNowPopover").className = "popover open";
            this._placePopover();
            document.getElementById("sapNowOverlay").classList.add("open");
        },

        // Abaixo do item se couber, senão acima, senão encostado na borda da tela
        _placePopover: function() {
            var pop = document.getElementById("sapNowPopover");
            var rect = this._popAnchorRect;
            if (!pop || !rect || !pop.classList.contains("open")) return;
            var GAP = 8, vw = window.innerWidth, vh = window.innerHeight;
            var w = pop.offsetWidth, h = pop.offsetHeight;

            var top, arrowCls = "";
            if (rect.bottom + GAP + h <= vh - GAP) {
                top = rect.bottom + GAP;
                arrowCls = " arrow-top";
            } else if (rect.top - GAP - h >= GAP) {
                top = rect.top - GAP - h;
                arrowCls = " arrow-bottom";
            } else {
                top = Math.max(GAP, vh - h - GAP);
            }
            var center = rect.left + rect.width / 2;
            var left = Math.max(GAP, Math.min(center - w / 2, vw - w - GAP));
            pop.style.left = left + "px";
            pop.style.top  = top  + "px";
            pop.className  = "popover open" + arrowCls;

            var styleEl = document.getElementById("snArrowStyle") || document.createElement("style");
            styleEl.id = "snArrowStyle";
            styleEl.textContent = "#sapNowPopover::before { left: " + (center - left) + "px !important; margin-left: 0 !important; }";
            if (!styleEl.parentNode) document.head.appendChild(styleEl);
        },

        _closePopover: function() {
            var pop = document.getElementById("sapNowPopover");
            var overlay = document.getElementById("sapNowOverlay");
            if (pop) pop.className = "popover";
            if (overlay) overlay.classList.remove("open");
            this._pendingCreate = null;
            this._popEditing = null;
            this._popSapTags = [];
        },

        // ── Time field helpers ──

        _slotOptions: function(selectedVal) {
            return SLOTS.map(function(s) {
                return "<option value='" + s + "'" + (s === selectedVal ? " selected" : "") + ">" + s + "</option>";
            }).join("");
        },

        _roomOptions: function(selectedVal) {
            var rooms = MR_ROOMS.slice();
            if (selectedVal && rooms.indexOf(selectedVal) === -1) rooms.unshift(selectedVal);
            return "<option value=''>A definir</option>" + rooms.map(function(r) {
                return "<option value='" + _esc(r) + "'" + (r === selectedVal ? " selected" : "") + ">" + _esc(r) + "</option>";
            }).join("");
        },

        _timeFields: function(type, startVal, endVal) {
            if (type === "meeting") {
                return [
                    "<div class='pop-row'>",
                    "  <div class='pop-field'><span class='pop-label'>Início</span>",
                    "    <select class='pop-select' id='snNewStart'>" + this._slotOptions(startVal) + "</select>",
                    "  </div>",
                    "  <div class='pop-field'><span class='pop-label'>Fim</span>",
                    "    <select class='pop-select' id='snNewEnd'>" + this._slotOptions(endVal) + "</select>",
                    "  </div>",
                    "</div>"
                ].join("");
            }
            return [
                "<div class='pop-row'>",
                "  <div class='pop-field'><span class='pop-label'>Início</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewStart' value='" + startVal + "'/>",
                "  </div>",
                "  <div class='pop-field'><span class='pop-label'>Fim</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewEnd' value='" + endVal + "'/>",
                "  </div>",
                "</div>"
            ].join("");
        },

        // Swap time fields when type chip changes (without closing popover)
        _rebuildTimeFields: function() {
            var chip = document.querySelector("#snTypeStrip .type-chip.selected");
            var type = chip ? chip.dataset.type : "meeting";
            var curStart = (document.getElementById("snNewStart") || {}).value || "09:00";
            var curEnd   = (document.getElementById("snNewEnd")   || {}).value || "";
            if (!curEnd || curEnd === curStart) {
                var sm = toMin(curStart);
                var delta = type === "meeting" ? 30 : 60;
                var em = sm + delta;
                curEnd = fmt2(Math.floor(em / 60)) + ":" + fmt2(em % 60);
            }
            var container = document.getElementById("snTimeFieldsRow");
            if (container) container.outerHTML = "<div id='snTimeFieldsRow'>" + this._timeFields(type, curStart, curEnd) + "</div>";
        },

        // ── CREATE ──

        _openCreatePopover: function(anchorEl, slot, personId, personName, oModel) {
            this._pendingCreate = { slot: slot, personId: parseInt(personId), personName: personName, day: oModel.getProperty("/currentDay") || 1 };
            this._popSapTags = personName ? [personName] : [];

            this._buildCascadePopover(anchorEl, slot, parseInt(personId), personName, oModel);
            this._openPopoverAt(anchorEl, true);
        },

        _buildCascadePopover: function(anchorEl, slot, personId, personName, oModel) {
            var that = this;

            document.getElementById("snPopTitle").textContent = "Novo Compromisso";
            document.getElementById("snPopSub").textContent   = personName ? slot + " · " + personName : "Selecione o tipo";

            document.getElementById("snPopBody").innerHTML = [
                "<div id='snPopErrStrip'></div>",
                "<div class='pop-field'>",
                "  <span class='pop-label'>Tipo *</span>",
                "  <div class='type-strip' id='snTypeStrip'>",
                "    <span class='type-chip meeting' data-type='meeting'>Meeting</span>",
                "    <span class='type-chip session' data-type='session'>Sessão</span>",
                "  </div>",
                "</div>",
                "<div id='snStep2'></div>",
                "<div id='snFields'></div>"
            ].join("");

            document.getElementById("snPopFooter").innerHTML =
                "<button class='sn-btn' id='snBtnCancel'>Cancelar</button>";
            document.getElementById("snBtnCancel").addEventListener("click", function() { that._closePopover(); });

            document.getElementById("snTypeStrip").addEventListener("click", function(e) {
                var chip = e.target.closest("[data-type]");
                if (!chip) return;
                document.querySelectorAll("#snTypeStrip .type-chip").forEach(function(c) { c.classList.remove("selected"); });
                chip.classList.add("selected");
                that._popSapTags = personName ? [personName] : [];
                if (chip.dataset.type === "meeting") {
                    that._cascadeStep2Meeting(slot, personId, personName, oModel);
                } else {
                    that._cascadeStep3Session(slot, personName, oModel, 60);
                }
            });
        },

        _cascadeStep2Meeting: function(slot, personId, personName, oModel) {
            var that = this;
            document.getElementById("snStep2").innerHTML = [
                "<div class='pop-field'>",
                "  <span class='pop-label'>Local *</span>",
                "  <div class='type-strip' id='snSubTypeStrip'>",
                "    <span class='type-chip meeting_room' data-sub='meeting_room'>Meeting Room</span>",
                "    <span class='type-chip internal'     data-sub='expert_bar'>Expert Bar</span>",
                "    <span class='type-chip other'        data-sub='other_location'>Outro local</span>",
                "  </div>",
                "</div>"
            ].join("");
            document.getElementById("snFields").innerHTML = "";
            // Remove Save if present
            var saveBtn = document.getElementById("snBtnSave");
            if (saveBtn) saveBtn.remove();

            document.getElementById("snSubTypeStrip").addEventListener("click", function(e) {
                var chip = e.target.closest("[data-sub]");
                if (!chip) return;
                document.querySelectorAll("#snSubTypeStrip .type-chip").forEach(function(c) { c.classList.remove("selected"); });
                chip.classList.add("selected");
                that._popSapTags = personName ? [personName] : [];
                var sub = chip.dataset.sub;
                if (sub === "meeting_room") {
                    var pc = that._pendingCreate || {};
                    var ed = that._popEditing;
                    var prefill = { responsible: pc.personName || "", sap_participants: pc.personName ? [pc.personName] : [] };
                    if (ed) Object.assign(prefill, {
                        editId: ed.id, title: ed.title, description: ed.description,
                        start_time: ed.start_time.substring(0, 5), end_time: ed.end_time.substring(0, 5),
                        confirmed: ed.confirmed, invites_sent: ed.invites_sent, registered_system: ed.registered_system
                    });
                    that._closePopover();
                    that._openMRDialog(null, pc.slot || "09:00", pc.personId, pc.personName, oModel, prefill);
                } else if (sub === "expert_bar") {
                    that._cascadeStep3Session(slot, personName, oModel, 30, true, true);
                } else {
                    that._cascadeStep3OtherLocation(slot, personName, oModel);
                }
            });
        },

        _ynChips: function(groupId, currentVal, label) {
            var y = currentVal === true || currentVal === "true";
            return [
                "<div class='pop-field'>",
                "  <span class='pop-label'>" + label + "</span>",
                "  <div class='yn-strip' id='" + groupId + "'>",
                "    <span class='yn-chip " + (y ? "sel-y" : "unsel") + "' data-yn='y'>Sim</span>",
                "    <span class='yn-chip " + (!y ? "sel-n" : "unsel") + "' data-yn='n'>Não</span>",
                "  </div>",
                "</div>"
            ].join("");
        },

        _attachYNListener: function(groupId, onChangeY) {
            var strip = document.getElementById(groupId);
            if (!strip) return;
            strip.addEventListener("click", function(e) {
                var chip = e.target.closest("[data-yn]");
                if (!chip) return;
                strip.querySelectorAll(".yn-chip").forEach(function(c) { c.className = "yn-chip unsel"; });
                var isY = chip.dataset.yn === "y";
                chip.className = "yn-chip " + (isY ? "sel-y" : "sel-n");
                if (onChangeY) onChangeY(isY);
            });
        },

        _ynValue: function(groupId) {
            return !!document.querySelector("#" + groupId + " .yn-chip.sel-y");
        },

        _cascadeStep3Session: function(slot, personName, oModel, deltaMin, hideLocation, showConfirmed) {
            var that = this;
            var startVal = slot || "09:00";
            var endVal   = _calcEndTime(startVal, deltaMin);
            var locField = hideLocation ? "" : [
                "<div class='pop-field'>",
                "  <span class='pop-label'>Local (opcional)</span>",
                "  <input class='pop-input' id='snNewLoc' placeholder='Ex.: Auditório Principal'/>",
                "</div>"
            ].join("");
            document.getElementById("snFields").innerHTML = [
                "<div class='pop-field'>",
                "  <span class='pop-label'>Título *</span>",
                "  <input class='pop-input' id='snNewTitle' placeholder='Ex.: Sessão SAP Build...' />",
                "</div>",
                "<div class='pop-row'>",
                "  <div class='pop-field'><span class='pop-label'>Início</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewStart' value='" + startVal + "'/>",
                "  </div>",
                "  <div class='pop-field'><span class='pop-label'>Fim</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewEnd' value='" + endVal + "'/>",
                "  </div>",
                "</div>",
                locField,
                "<div class='pop-field'>",
                "  <span class='pop-label'>Participantes SAP</span>",
                "  <div class='mr-ac-wrap'>",
                "    <div class='mr-tags' id='snPopSapTags'><input class='mr-tag-input' id='snPopSapInput' placeholder='Buscar colaborador SAP...' autocomplete='off'/></div>",
                "    <div class='mr-ac-drop' id='snPopSapDrop'></div>",
                "  </div>",
                "</div>",
                showConfirmed ? [
                    "<div class='yn-section'>",
                    this._ynChips("snConfirmedStrip", false, "Reunião Confirmada?"),
                    "<div id='snInvitesRow' class='yn-invites-row disabled'>",
                    this._ynChips("snInvitesStrip", false, "Invites enviados?"),
                    "</div>",
                    "</div>"
                ].join("") : ""
            ].join("");
            this._addSaveButton(oModel);
            this._renderSapTags(this._popSapTags, "snPopSapTags", "snPopSapInput", "snPopSapDrop");
            this._attachSapTagInput(this._popSapTags, "snPopSapTags", "snPopSapInput", "snPopSapDrop");
            if (showConfirmed) {
                that._attachYNListener("snConfirmedStrip", function(isY) {
                    var row = document.getElementById("snInvitesRow");
                    if (row) isY ? row.classList.remove("disabled") : row.classList.add("disabled");
                });
                that._attachYNListener("snInvitesStrip", null);
            }
            setTimeout(function() { var t = document.getElementById("snNewTitle"); if (t) t.focus(); }, 30);
            setTimeout(function() { that._attachEndTimeAutoFill("snNewStart", "snNewEnd", deltaMin, false); }, 0);
        },

        _cascadeStep3OtherLocation: function(slot, personName, oModel) {
            var that = this;
            var startVal = slot || "09:00";
            var endVal   = _calcEndTime(startVal, 30);
            document.getElementById("snFields").innerHTML = [
                "<div class='pop-field'>",
                "  <span class='pop-label'>Título *</span>",
                "  <input class='pop-input' id='snNewTitle' placeholder='Ex.: Meeting externo...' />",
                "</div>",
                "<div class='pop-field'>",
                "  <span class='pop-label'>Local *</span>",
                "  <input class='pop-input' id='snNewLoc' placeholder='Ex.: Sala 301, Escritório SP'/>",
                "</div>",
                "<div class='pop-row'>",
                "  <div class='pop-field'><span class='pop-label'>Início</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewStart' value='" + startVal + "'/>",
                "  </div>",
                "  <div class='pop-field'><span class='pop-label'>Fim</span>",
                "    <input class='pop-input' type='time' step='300' id='snNewEnd' value='" + endVal + "'/>",
                "  </div>",
                "</div>",
                "<div class='pop-field'>",
                "  <span class='pop-label'>Participantes SAP</span>",
                "  <div class='mr-ac-wrap'>",
                "    <div class='mr-tags' id='snPopSapTags'><input class='mr-tag-input' id='snPopSapInput' placeholder='Buscar colaborador SAP...' autocomplete='off'/></div>",
                "    <div class='mr-ac-drop' id='snPopSapDrop'></div>",
                "  </div>",
                "</div>",
                "<div class='yn-section'>",
                this._ynChips("snConfirmedStrip", false, "Reunião Confirmada?"),
                "<div id='snInvitesRow' class='yn-invites-row disabled'>",
                this._ynChips("snInvitesStrip", false, "Invites enviados?"),
                "</div>",
                "</div>"
            ].join("");
            this._addSaveButton(oModel);
            this._renderSapTags(this._popSapTags, "snPopSapTags", "snPopSapInput", "snPopSapDrop");
            this._attachSapTagInput(this._popSapTags, "snPopSapTags", "snPopSapInput", "snPopSapDrop");
            that._attachYNListener("snConfirmedStrip", function(isY) {
                var row = document.getElementById("snInvitesRow");
                if (row) isY ? row.classList.remove("disabled") : row.classList.add("disabled");
            });
            that._attachYNListener("snInvitesStrip", null);
            setTimeout(function() { var t = document.getElementById("snNewTitle"); if (t) t.focus(); }, 30);
            setTimeout(function() { that._attachEndTimeAutoFill("snNewStart", "snNewEnd", 30, false); }, 0);
        },

        _addSaveButton: function(oModel) {
            if (document.getElementById("snBtnSave")) return;
            var that = this;
            var btn = document.createElement("button");
            btn.id = "snBtnSave";
            btn.className = "sn-btn primary";
            btn.textContent = "Salvar";
            btn.addEventListener("click", function() {
                if (that._popEditing) that._saveEdit(that._popEditing.id, oModel);
                else that._saveCreate(oModel);
            });
            document.getElementById("snPopFooter").appendChild(btn);
        },

        _saveCreate: function(oModel) {
            var title = (document.getElementById("snNewTitle") || {}).value || "";
            if (!title.trim()) { this._showPopoverError("Título obrigatório"); return; }

            var typeChip = document.querySelector("#snTypeStrip .type-chip.selected");
            var type = typeChip ? typeChip.dataset.type : null;
            if (!type) return;

            var subChip = document.querySelector("#snSubTypeStrip .type-chip.selected");
            var subType = subChip ? subChip.dataset.sub : null;
            if (type === "meeting" && !subType) return;

            var start    = (document.getElementById("snNewStart") || {}).value || "09:00";
            var end      = (document.getElementById("snNewEnd")   || {}).value || start;
            var location = (document.getElementById("snNewLoc")   || {}).value || "";
            if (type === "meeting" && subType === "expert_bar" && !location) location = "Expert Bar";

            var people   = oModel.getProperty("/people") || [];
            var sapNames = (this._popSapTags || []).slice();
            var personIds = sapNames.map(function(name) {
                var p = people.find(function(person) { return person.name === name; });
                return p ? p.id : null;
            }).filter(function(id) { return id !== null; });
            if (!personIds.length) { this._showPopoverError("Selecione pelo menos um participante"); return; }

            var timeError = this._timeError(oModel, start, end);
            if (timeError) { this._showPopoverError(timeError); return; }

            var day = oModel.getProperty("/currentDay") || 1;
            var payload = {
                person_ids:       personIds,
                day:              day,
                title:            title.trim(),
                type:             type,
                start_time:       start,
                end_time:         end,
                location:         location.trim(),
                meeting_type:     (type === "meeting" && subType) ? subType : null,
                sap_participants: sapNames,
                confirmed:        this._ynValue("snConfirmedStrip"),
                invites_sent:     this._ynValue("snConfirmedStrip") ? this._ynValue("snInvitesStrip") : false
            };

            var that = this;
            this._checkConflict(payload, null).then(function(result) {
                that._confirmConflicts(result.conflicts, function() {
                    that._closePopover();
                    fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
                        .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return that._refreshAppointments(oModel); })
                        .catch(function(err) { that._showToast("Erro ao salvar: " + err.message, "error"); });
                });
            }).catch(function() {
                that._closePopover();
                fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
                    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return that._refreshAppointments(oModel); })
                    .catch(function(err) { that._showToast("Erro ao salvar: " + err.message, "error"); });
            });
        },

        // ── VIEW / EDIT / DELETE ──

        _openViewPopover: function(anchorEl, apptId, oModel) {
            var appointments = oModel.getProperty("/appointments") || [];
            var people       = oModel.getProperty("/people") || [];
            var a = appointments.find(function(x) { return x.id === apptId; });
            if (!a) return;
            var person     = people.find(function(p) { return p.id === a.person_id; });
            var personName = person ? person.name : "";
            var tc         = TYPE_COLORS[a.meeting_type === "meeting_room" ? "meeting_room" : a.type] || TYPE_COLORS.other;
            var startSlot  = a.start_time ? a.start_time.substring(0, 5) : "";
            var endSlot    = a.end_time   ? a.end_time.substring(0, 5)   : "";

            document.getElementById("snPopTitle").textContent = a.title || "";
            document.getElementById("snPopSub").textContent   = personName + " · " + startSlot + " – " + endSlot;

            document.getElementById("snPopBody").innerHTML = [
                "<div class='pop-view-row'><span class='pop-view-key'>Tipo</span><span class='pop-view-val'>",
                "<span class='pop-type-badge' style='background:" + tc.bg + ";border:1.5px solid " + tc.border + ";color:" + tc.text + "'>" + tc.label + "</span>",
                "</span></div>",
                "<div class='pop-view-row'><span class='pop-view-key'>Horário</span><span class='pop-view-val'>" + startSlot + " – " + endSlot + "</span></div>",
                "<div class='pop-view-row'><span class='pop-view-key'>Pessoa</span><span class='pop-view-val'>" + personName + "</span></div>",
                a.location ? "<div class='pop-view-row'><span class='pop-view-key'>Local</span><span class='pop-view-val'>" + a.location + "</span></div>" : "",
                a.meeting_type === "meeting_room" && a.responsible ? "<div class='pop-view-row'><span class='pop-view-key'>Responsável</span><span class='pop-view-val'>" + a.responsible + "</span></div>" : "",
                a.meeting_type === "meeting_room" && a.company     ? "<div class='pop-view-row'><span class='pop-view-key'>Empresa</span><span class='pop-view-val'>" + a.company + "</span></div>" : "",
                a.type === "meeting" ? [
                    "<div class='pop-view-row'><span class='pop-view-key'>Status</span>",
                    "<span class='pop-view-val'>",
                    (a.confirmed
                        ? "● Confirmada" + (a.invites_sent ? " · invite enviado" : " · invite pendente")
                        : "○ Aguardando Confirmação"),
                    "</span></div>"
                ].join("") : "",
                a.meeting_type === "meeting_room" && a.acceleration_type ? "<div class='pop-view-row'><span class='pop-view-key'>Tipo MR</span><span class='pop-view-val'>" + (a.acceleration_type === "acceleration" ? "Aceleração" : "Geração de Demanda") + (a.opp_id ? " — " + a.opp_id : "") + "</span></div>" : "",
                a.meeting_type === "meeting_room" ? "<div class='pop-view-row'><span class='pop-view-key'>No Sistema</span><span class='pop-view-val'>" + (a.registered_system ? "✓ Sim" : "Não") + "</span></div>" : ""
            ].join("");

            var postStatus = a.post_status || "pending";
            document.getElementById("snPopBody").innerHTML += [
                "<div class='post-section'>",
                "  <div class='pop-label' style='margin-bottom:.375rem'>Resultado da Reunião</div>",
                "  <div class='post-status-strip' id='snPostStatusStrip'>",
                "    <span class='post-chip" + (postStatus === "pending"     ? " selected" : "") + "' data-ps='pending'>Pendente</span>",
                "    <span class='post-chip chip-happened" + (postStatus === "happened"   ? " selected" : "") + "' data-ps='happened'>Aconteceu</span>",
                "    <span class='post-chip chip-cancelled" + (postStatus === "cancelled"  ? " selected" : "") + "' data-ps='cancelled'>Cancelada</span>",
                "    <span class='post-chip chip-noshow" + (postStatus === "no_show"     ? " selected" : "") + "' data-ps='no_show'>No-show</span>",
                "    <span class='post-chip chip-rescheduled" + (postStatus === "rescheduled" ? " selected" : "") + "' data-ps='rescheduled'>Reagendada</span>",
                "  </div>",
                "  <div class='pop-field' style='margin-top:.5rem'>",
                "    <span class='pop-label'>Nota</span>",
                "    <textarea class='pop-input' id='snPostNote' rows='2' style='height:auto;resize:vertical;padding:.375rem .5rem;font-size:.75rem'>" + _esc(a.post_note || "") + "</textarea>",
                "  </div>",
                "</div>"
            ].join("");

            document.querySelectorAll("#snPostStatusStrip .post-chip").forEach(function(chip) {
                chip.addEventListener("click", function() {
                    document.querySelectorAll("#snPostStatusStrip .post-chip").forEach(function(c) { c.classList.remove("selected"); });
                    chip.classList.add("selected");
                });
            });

            var that = this;

            document.getElementById("snPopFooter").innerHTML = [
                "<button class='sn-btn danger' id='snBtnDelete'>Excluir</button>",
                "<div style='flex:1'></div>",
                "<button class='sn-btn' id='snBtnClose'>Fechar</button>",
                "<button class='sn-btn' id='snBtnSavePost'>Salvar resultado</button>",
                "<button class='sn-btn primary' id='snBtnEdit'>Editar</button>"
            ].join("");
            document.getElementById("snBtnDelete").addEventListener("click", function() {
                var footer = document.getElementById("snPopFooter");
                footer.innerHTML = [
                    "<span style='font-size:.8125rem;color:#bb0000;flex:1'>Excluir este compromisso?</span>",
                    "<button class='sn-btn danger' id='snBtnConfirmDel'>Sim, excluir</button>",
                    "<button class='sn-btn' id='snBtnCancelDel'>Cancelar</button>"
                ].join("");
                document.getElementById("snBtnConfirmDel").addEventListener("click", function() {
                    that._deleteAppointment(apptId, oModel);
                });
                document.getElementById("snBtnCancelDel").addEventListener("click", function() {
                    that._closePopover();
                    that._openViewPopover(anchorEl, apptId, oModel);
                });
            });
            document.getElementById("snBtnClose").addEventListener("click", function() { that._closePopover(); });
            document.getElementById("snBtnSavePost").addEventListener("click", function() {
                var chip = document.querySelector("#snPostStatusStrip .post-chip.selected");
                var payload = {
                    post_status: chip ? chip.dataset.ps : "pending",
                    post_note:   (document.getElementById("snPostNote") || {}).value || ""
                };
                fetch("/api/appointments/" + apptId, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                }).then(function(r) {
                    if (!r.ok) throw new Error("HTTP " + r.status);
                    that._showToast("Resultado salvo ✓", "success");
                    return that._refreshAppointments(oModel);
                }).catch(function(err) {
                    that._showToast("Erro: " + err.message, "error");
                });
            });
            document.getElementById("snBtnEdit").addEventListener("click", function() {
                if (a.meeting_type === "meeting_room") {
                    that._closePopover();
                    var slot = a.start_time ? a.start_time.substring(0, 5) : "09:00";
                    that._openMRDialog(null, slot, a.person_id, personName, oModel, {
                        editId: a.id,
                        title: a.title, description: a.description,
                        start_time: slot, end_time: a.end_time ? a.end_time.substring(0,5) : "",
                        location: a.location || "",
                        responsible: a.responsible, company: a.company,
                        acceleration_type: a.acceleration_type, opp_id: a.opp_id,
                        client_participants: a.client_participants || [],
                        sap_participants: a.sap_participants || [],
                        confirmed:         a.confirmed || false,
                        invites_sent:      a.invites_sent || false,
                        registered_system: a.registered_system || false
                    });
                } else {
                    that._switchToEdit(anchorEl, a, oModel);
                }
            });

            this._openPopoverAt(anchorEl, false);
        },

        _switchToEdit: function(anchorEl, a, oModel) {
            this._closePopover();
            var people = oModel.getProperty("/people") || [];
            var person = people.find(function(p) { return p.id === a.person_id; });
            var slot   = a.start_time ? a.start_time.substring(0, 5) : "09:00";
            var personName = person ? person.name : "";
            var that   = this;

            this._popEditing = a;
            // Build cascade popover base
            this._pendingCreate = { slot: slot, personId: a.person_id, personName: personName, day: oModel.getProperty("/currentDay") || 1 };
            var rowIds = (oModel.getProperty("/appointments") || [])
                .filter(function(x) { return x.id === a.id; }).map(function(x) { return x.person_id; });
            this._popSapTags = people.filter(function(p) { return rowIds.indexOf(p.id) !== -1; }).map(function(p) { return p.name; });
            this._buildCascadePopover(anchorEl, slot, a.person_id, personName, oModel);

            this._openPopoverAt(anchorEl, true);

            // Advance cascade to correct step programmatically
            // Step: select type chip
            document.querySelectorAll("#snTypeStrip .type-chip").forEach(function(c) {
                c.classList.toggle("selected", c.dataset.type === a.type);
            });

            if (a.type === "meeting") {
                that._cascadeStep2Meeting(slot, a.person_id, personName, oModel);
                // Select sub-type chip
                setTimeout(function() {
                    document.querySelectorAll("#snSubTypeStrip .type-chip").forEach(function(c) {
                        c.classList.toggle("selected", c.dataset.sub === a.meeting_type);
                    });
                    // Advance to step 3 (expert_bar / other_location only — meeting_room handled by dialog)
                    if (a.meeting_type === "expert_bar") {
                        that._cascadeStep3Session(slot, personName, oModel, 30, true, true);
                    } else if (a.meeting_type === "other_location") {
                        that._cascadeStep3OtherLocation(slot, personName, oModel);
                    }
                    that._fillEditFields(a, slot);
                }, 20);
            } else {
                that._cascadeStep3Session(slot, personName, oModel, 60);
                setTimeout(function() {
                    that._fillEditFields(a, slot);
                }, 20);
            }
        },

        _fillEditFields: function(a, slot) {
            var t = document.getElementById("snNewTitle");
            if (t) t.value = a.title || "";
            var startEl = document.getElementById("snNewStart");
            if (startEl) startEl.value = a.start_time ? a.start_time.substring(0, 5) : slot;
            var endEl = document.getElementById("snNewEnd");
            if (endEl) endEl.value = a.end_time ? a.end_time.substring(0, 5) : slot;
            var locEl = document.getElementById("snNewLoc");
            if (locEl) locEl.value = a.location || "";
            var titleEl = document.getElementById("snPopTitle");
            if (titleEl) titleEl.textContent = "Editar Compromisso";
            function setYN(groupId, val) {
                var strip = document.getElementById(groupId);
                if (!strip) return;
                strip.querySelectorAll(".yn-chip").forEach(function(c) { c.className = "yn-chip unsel"; });
                var target = strip.querySelector("[data-yn='" + (val ? "y" : "n") + "']");
                if (target) target.className = "yn-chip " + (val ? "sel-y" : "sel-n");
            }
            setYN("snConfirmedStrip",  a.confirmed || false);
            setYN("snInvitesStrip",    a.invites_sent || false);
            var invRow = document.getElementById("snInvitesRow") ||
                         document.getElementById("snMRInvitesRow");
            if (invRow) {
                if (a.confirmed) invRow.classList.remove("disabled");
                else             invRow.classList.add("disabled");
            }
        },

        _saveEdit: function(apptId, oModel) {
            var title = (document.getElementById("snNewTitle") || {}).value || "";
            if (!title.trim()) { this._showPopoverError("Título obrigatório"); return; }
            var selectedChip = document.querySelector("#snTypeStrip .type-chip.selected");
            var type     = selectedChip ? selectedChip.dataset.type : "meeting";
            var subChip  = document.querySelector("#snSubTypeStrip .type-chip.selected");
            var subType  = subChip ? subChip.dataset.sub : null;
            var start    = (document.getElementById("snNewStart") || {}).value || "";
            var end      = (document.getElementById("snNewEnd")   || {}).value || start;
            var timeError = this._timeError(oModel, start, end);
            if (timeError) { this._showPopoverError(timeError); return; }

            var rows     = (oModel.getProperty("/appointments") || []).filter(function(a) { return a.id === apptId; });
            var existing = rows[0] || {};
            var people   = oModel.getProperty("/people") || [];
            var names    = (this._popSapTags || []).slice();
            var personIds = people.filter(function(p) { return names.indexOf(p.name) !== -1; }).map(function(p) { return p.id; });
            if (!personIds.length) { this._showPopoverError("Selecione pelo menos um participante"); return; }

            // Só envia campos que estão no formulário, para não apagar os demais
            var payload = { title: title.trim(), type: type, start_time: start, end_time: end,
                            meeting_type: (type === "meeting" && subType) ? subType : null,
                            person_ids: personIds, sap_participants: names };
            var locEl = document.getElementById("snNewLoc");
            if (locEl) payload.location = locEl.value.trim();
            if (document.getElementById("snConfirmedStrip")) {
                payload.confirmed    = this._ynValue("snConfirmedStrip");
                payload.invites_sent = payload.confirmed ? this._ynValue("snInvitesStrip") : false;
            }
            var that = this;
            var checkPayload = Object.assign({ location: existing.location }, payload, {
                day: oModel.getProperty("/currentDay") || 1
            });
            this._checkConflict(checkPayload, apptId).then(function(result) {
                that._confirmConflicts(result.conflicts, function() {
                    that._closePopover();
                    fetch("/api/appointments/" + apptId, {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload)
                    }).then(function(r) {
                        if (!r.ok) throw new Error("HTTP " + r.status);
                        return that._refreshAppointments(oModel);
                    }).catch(function(err) { that._showToast("Erro ao editar: " + err.message, "error"); });
                });
            }).catch(function() {
                that._closePopover();
                fetch("/api/appointments/" + apptId, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                }).then(function(r) {
                    if (!r.ok) throw new Error("HTTP " + r.status);
                    return that._refreshAppointments(oModel);
                }).catch(function(err) { that._showToast("Erro ao editar: " + err.message, "error"); });
            });
        },


        _deleteAppointment: function(apptId, oModel) {
            var that = this;
            this._closePopover();
            fetch("/api/appointments/" + apptId, { method: "DELETE" })
                .then(function(r) {
                    if (!r.ok) throw new Error("HTTP " + r.status);
                    return that._refreshAppointments(oModel);
                }).catch(function(err) {
                    that._showToast("Erro ao excluir: " + err.message, "error");
                });
        },

        // ── Now line ──

        _startNowLineTicker: function(oModel) {
            var that = this;
            if (this._nowLineTimer) clearInterval(this._nowLineTimer);
            this._nowLineTimer = setInterval(function() { that._renderNowLine(oModel); }, 60000);
            this._renderNowLine(oModel);
        },

        _renderNowLine: function(oModel) {
            var wrap = document.getElementById("sapnow-grid-wrap");
            if (!wrap) return;

            var now = new Date();
            var existing = document.getElementById("sn-now-line");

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
                existing.id = "sn-now-line";
                wrap.appendChild(existing);
            }
            existing.style.top   = top + "px";
            existing.style.width = wrap.scrollWidth + "px";
            existing.style.right = "auto";
        },

        // ── Meeting Room dialog ──

        _ensureMRDialogDOM: function() {
            if (document.getElementById("snMRDialog")) return;
            var dlg = document.createElement("div");
            dlg.id = "snMRDialog";
            dlg.innerHTML = [
                "<div id='snMRBox'>",
                "  <div class='mr-header'>",
                "    <div><div class='mr-header-title' id='snMRTitle'>Meeting Room</div><div class='mr-header-sub' id='snMRSub'></div></div>",
                "    <button class='pop-close' id='snMRClose'>✕</button>",
                "  </div>",
                "  <div class='mr-body' id='snMRBody'></div>",
                "  <div class='mr-footer' id='snMRFooter'></div>",
                "</div>"
            ].join("");
            document.body.appendChild(dlg);
            var that = this;
            document.getElementById("snMRClose").addEventListener("click", function() { that._closeMRDialog(); });
            dlg.addEventListener("click", function(e) { if (e.target === dlg) that._closeMRDialog(); });
        },

        _closeMRDialog: function() {
            var dlg = document.getElementById("snMRDialog");
            if (dlg) dlg.classList.remove("open");
            this._mrSapTags = [];
            this._mrClientTags = [];
        },

        _openMRDialog: function(anchorEl, slot, personId, personName, oModel, prefill) {
            this._ensureMRDialogDOM();
            prefill = prefill || {};
            var day = oModel.getProperty("/currentDay") || 1;
            this._mrSapTags    = (prefill.sap_participants || []).slice();
            this._mrClientTags = (prefill.client_participants || []).slice();
            this._mrEditId     = prefill.editId || null;

            var startMin = toMin(slot);
            var snappedStart = SLOTS.filter(function(s) { return toMin(s) <= startMin; }).pop() || SLOTS[0];
            var endMin       = toMin(snappedStart) + 60;
            var meetingEndSlot = SLOTS.find(function(s) { return toMin(s) >= endMin; }) || SLOTS[SLOTS.length - 1];
            var startSlot = prefill.start_time || snappedStart;
            var endSlot   = prefill.end_time   || meetingEndSlot;

            document.getElementById("snMRTitle").textContent = prefill.editId ? "Editar Meeting Room" : "Novo Meeting Room";
            document.getElementById("snMRSub").textContent   = personName + " · " + slot;

            var accType = prefill.acceleration_type || "demand_gen";

            document.getElementById("snMRBody").innerHTML = [
                "<div class='mr-msg-strip' id='snMRMsgStrip'></div>",
                // Title + Description
                "<div>",
                "  <div class='mr-section-title'>Informações Gerais</div>",
                "  <div style='display:flex;flex-direction:column;gap:.625rem'>",
                "    <div class='pop-field'><span class='pop-label'>Título *</span>",
                "      <input class='pop-input' id='snMRFTitle' value='" + _esc(prefill.title || "") + "' placeholder='Ex.: Executive Briefing — Empresa X'/>",
                "      <div class='mr-error-msg' id='snMRFTitleErr'></div>",
                "    </div>",
                "    <div class='pop-field'><span class='pop-label'>Descrição</span>",
                "      <textarea class='pop-input' id='snMRFDesc' rows='2' style='height:auto;padding:.5rem .625rem;resize:vertical'>" + _esc(prefill.description || "") + "</textarea>",
                "    </div>",
                "  </div>",
                "</div>",
                // Horário
                "<div>",
                "  <div class='mr-section-title'>Horário</div>",
                "  <div class='mr-row'>",
                "    <div class='pop-field'><span class='pop-label'>Início</span>",
                "      <select class='pop-select' id='snMRFStart'>" + this._slotOptions(startSlot) + "</select>",
                "    </div>",
                "    <div class='pop-field'><span class='pop-label'>Fim</span>",
                "      <select class='pop-select' id='snMRFEnd'>" + this._slotOptions(endSlot) + "</select>",
                "    </div>",
                "  </div>",
                "  <div class='pop-field' style='margin-top:.625rem'><span class='pop-label'>Sala</span>",
                "    <select class='pop-select' id='snMRFRoom'>" + this._roomOptions(prefill.location) + "</select>",
                "  </div>",
                "</div>",
                // Responsável + Empresa
                "<div>",
                "  <div class='mr-section-title'>Responsável</div>",
                "  <div class='mr-row'>",
                "    <div class='pop-field'><span class='pop-label'>Responsável SAP *</span>",
                "      <div class='mr-ac-wrap'>",
                "        <input class='pop-input' id='snMRFResp' value='" + _esc(prefill.responsible || "") + "' placeholder='Nome do responsável'/>",
                "        <div class='mr-ac-drop' id='snMRFRespDrop'></div>",
                "      </div>",
                "      <div class='mr-error-msg' id='snMRFRespErr'></div>",
                "    </div>",
                "    <div class='pop-field'><span class='pop-label'>Empresa do Cliente *</span>",
                "      <input class='pop-input' id='snMRFCompany' value='" + _esc(prefill.company || "") + "' placeholder='Ex.: Aurora Saúde'/>",
                "      <div class='mr-error-msg' id='snMRFCompanyErr'></div>",
                "    </div>",
                "  </div>",
                "</div>",
                // Aceleração / Demanda
                "<div>",
                "  <div class='mr-section-title'>Tipo de Reunião</div>",
                "  <div style='display:flex;gap:.5rem;flex-direction:column'>",
                "    <div class='type-strip' id='snMRAccStrip'>",
                "      <span class='type-chip internal" + (accType === "demand_gen" ? " selected" : "") + "' data-acc='demand_gen'>Geração de Demanda</span>",
                "      <span class='type-chip meeting" + (accType === "acceleration" ? " selected" : "") + "' data-acc='acceleration'>Aceleração</span>",
                "    </div>",
                "    <div id='snMROppRow' style='display:" + (accType === "acceleration" ? "block" : "none") + "'>",
                "      <div class='pop-field'><span class='pop-label'>Opp ID *</span>",
                "        <input class='pop-input' id='snMRFOppId' value='" + _esc(prefill.opp_id || "") + "' placeholder='Ex.: 0001234567'/>",
                "        <div class='mr-error-msg' id='snMRFOppIdErr'></div>",
                "      </div>",
                "    </div>",
                "  </div>",
                "</div>",
                // Participantes Clientes
                "<div>",
                "  <div class='mr-section-title'>Participantes — Cliente</div>",
                "  <div class='pop-field'>",
                "    <div class='mr-tags' id='snMRClientTags' style='cursor:pointer' tabindex='0'></div>",
                "    <div class='mr-error-msg' id='snMRClientTagsErr'></div>",
                "    <div style='font-size:.6875rem;color:#6a6d70;margin-top:.25rem'>Clique para adicionar participante(s) cliente</div>",
                "  </div>",
                "</div>",
                // Participantes SAP
                "<div>",
                "  <div class='mr-section-title'>Participantes — SAP</div>",
                "  <div class='mr-ac-wrap'>",
                "    <div class='mr-tags' id='snMRSapTags'><input class='mr-tag-input' id='snMRSapInput' placeholder='Buscar colaborador SAP...' autocomplete='off'/></div>",
                "    <div class='mr-ac-drop' id='snMRSapDrop'></div>",
                "  </div>",
                "</div>",
                "<div class='yn-section'>",
                "  <div class='mr-section-title'>Status da Reunião</div>",
                "  <div class='mr-row'>",
                "    <div>",
                this._ynChips("snMRConfirmedStrip", prefill.confirmed || false, "Reunião Confirmada?"),
                "      <div id='snMRInvitesRow' class='yn-invites-row" + (!prefill.confirmed ? " disabled" : "") + "'>",
                this._ynChips("snMRInvitesStrip", prefill.invites_sent || false, "Invites enviados?"),
                "      </div>",
                "    </div>",
                "    <div>",
                this._ynChips("snMRRegisteredStrip", prefill.registered_system || false, "Registrado no Sistema?"),
                "    </div>",
                "  </div>",
                "</div>"
            ].join("");

            var that = this;

            // Aceleração toggle
            document.getElementById("snMRAccStrip").addEventListener("click", function(e) {
                var chip = e.target.closest("[data-acc]");
                if (!chip) return;
                document.querySelectorAll("#snMRAccStrip .type-chip").forEach(function(c) { c.classList.remove("selected"); });
                chip.classList.add("selected");
                document.getElementById("snMROppRow").style.display = chip.dataset.acc === "acceleration" ? "block" : "none";
            });

            // Responsável autocomplete (SAP_PARTICIPANTS flat list)
            this._attachSingleAC("snMRFResp", "snMRFRespDrop", this._flatSAPNames());

            // Status da Reunião Y/N listeners
            this._attachYNListener("snMRConfirmedStrip", function(isY) {
                var row = document.getElementById("snMRInvitesRow");
                if (row) {
                    if (isY) {
                        row.classList.remove("disabled");
                    } else {
                        row.classList.add("disabled");
                        var invStrip = document.getElementById("snMRInvitesStrip");
                        if (invStrip) {
                            invStrip.querySelectorAll(".yn-chip").forEach(function(c) { c.className = "yn-chip unsel"; });
                            var nChip = invStrip.querySelector("[data-yn='n']");
                            if (nChip) nChip.className = "yn-chip sel-n";
                        }
                    }
                }
            });
            this._attachYNListener("snMRInvitesStrip", null);
            this._attachYNListener("snMRRegisteredStrip", null);

            // Client participants — click tag area opens add dialog
            this._mrClientTags = (prefill.client_participants || []).slice();
            this._renderClientTags();
            document.getElementById("snMRClientTags").addEventListener("click", function() {
                that._openClientParticipantDialog();
            });

            // SAP participants autocomplete + tags
            this._mrSapTags = (prefill.sap_participants || []).slice();
            this._renderSapTags(this._mrSapTags, "snMRSapTags", "snMRSapInput", "snMRSapDrop");
            this._attachSapTagInput(this._mrSapTags, "snMRSapTags", "snMRSapInput", "snMRSapDrop");

            // Auto-add Responsável to SAP participants on blur
            var respInput = document.getElementById("snMRFResp");
            if (respInput) {
                respInput.addEventListener("blur", function() {
                    var val = respInput.value.trim();
                    if (val && !that._mrSapTags.includes(val)) {
                        that._mrSapTags.push(val);
                        that._renderSapTags(that._mrSapTags, "snMRSapTags", "snMRSapInput", "snMRSapDrop");
                        that._attachSapTagInput(that._mrSapTags, "snMRSapTags", "snMRSapInput", "snMRSapDrop");
                    }
                });
            }

            document.getElementById("snMRFooter").innerHTML = [
                "<button class='sn-btn' id='snMRBtnCancel'>Cancelar</button>",
                "<button class='sn-btn primary' id='snMRBtnSave'>Salvar</button>"
            ].join("");
            document.getElementById("snMRBtnCancel").addEventListener("click", function() { that._closeMRDialog(); });
            document.getElementById("snMRBtnSave").addEventListener("click", function() { that._saveMRDialog(personId, day, oModel); });

            // Store context
            this._mrContext = { personId: parseInt(personId), day: day, personName: personName };

            document.getElementById("snMRDialog").classList.add("open");
            var that2 = this;
            setTimeout(function() { var t = document.getElementById("snMRFTitle"); if (t) t.focus(); }, 60);
            setTimeout(function() { that2._attachEndTimeAutoFill("snMRFStart", "snMRFEnd", 30, true); }, 0);
        },

        _attachEndTimeAutoFill: function(startId, endId, deltaMin, useSlotSelect) {
            var startEl = document.getElementById(startId);
            var endEl   = document.getElementById(endId);
            if (!startEl || !endEl) return;
            startEl.addEventListener("change", function() {
                var startVal = startEl.value;
                var endVal   = endEl.value;
                if (!startVal) return;
                if (!endVal || toMin(endVal) <= toMin(startVal)) {
                    var newEndMin = Math.min(toMin(startVal) + deltaMin, 20 * 60);
                    var newEndStr = fmt2(Math.floor(newEndMin / 60)) + ":" + fmt2(newEndMin % 60);
                    if (useSlotSelect) {
                        var slot = SLOTS.find(function(s) { return toMin(s) >= newEndMin; })
                                   || SLOTS[SLOTS.length - 1];
                        endEl.value = slot;
                    } else {
                        endEl.value = newEndStr;
                    }
                }
            });
        },

        _flatSAPNames: function() {
            var names = [];
            SAP_PARTICIPANTS.forEach(function(g) { names = names.concat(g.members); });
            return names;
        },

        _attachSingleAC: function(inputId, dropId, names) {
            var input = document.getElementById(inputId);
            var drop  = document.getElementById(dropId);
            if (!input || !drop) return;
            var focusIdx = -1;

            function show(items) {
                if (!items.length) { drop.classList.remove("open"); return; }
                drop.innerHTML = items.map(function(n, i) {
                    return "<div class='mr-ac-item' data-name='" + _esc(n) + "' data-i='" + i + "'>" + n + "</div>";
                }).join("");
                focusIdx = -1;
                drop.classList.add("open");
            }

            input.addEventListener("input", function() {
                var q = input.value.trim().toLowerCase();
                if (!q) { drop.classList.remove("open"); return; }
                show(names.filter(function(n) { return n.toLowerCase().includes(q); }).slice(0, 8));
            });
            drop.addEventListener("mousedown", function(e) {
                var item = e.target.closest("[data-name]");
                if (!item) return;
                e.preventDefault();
                input.value = item.dataset.name;
                drop.classList.remove("open");
            });
            input.addEventListener("keydown", function(e) {
                var items = drop.querySelectorAll(".mr-ac-item");
                if (e.key === "ArrowDown") { focusIdx = Math.min(focusIdx + 1, items.length - 1); items.forEach(function(it, i) { it.classList.toggle("focused", i === focusIdx); }); e.preventDefault(); }
                else if (e.key === "ArrowUp") { focusIdx = Math.max(focusIdx - 1, 0); items.forEach(function(it, i) { it.classList.toggle("focused", i === focusIdx); }); e.preventDefault(); }
                else if (e.key === "Enter" && focusIdx >= 0) { input.value = items[focusIdx].dataset.name; drop.classList.remove("open"); e.preventDefault(); }
                else if (e.key === "Escape") { drop.classList.remove("open"); }
            });
            input.addEventListener("blur", function() { setTimeout(function() { drop.classList.remove("open"); }, 150); });
        },

        _renderClientTags: function() {
            var container = document.getElementById("snMRClientTags");
            if (!container) return;
            var tags = this._mrClientTags || [];
            container.innerHTML = tags.map(function(p, i) {
                return "<span class='mr-tag client'>" + _esc(p.name) + (p.email ? " &lt;" + _esc(p.email) + "&gt;" : "") +
                    "<button class='mr-tag-del' data-ci='" + i + "' onclick='event.stopPropagation()'>✕</button></span>";
            }).join("") + "<span style='font-size:.8125rem;color:#0070f2;padding:.125rem 0'>+ Adicionar</span>";

            var that = this;
            container.querySelectorAll(".mr-tag-del").forEach(function(btn) {
                btn.addEventListener("click", function(e) {
                    e.stopPropagation();
                    that._mrClientTags.splice(parseInt(btn.dataset.ci), 1);
                    that._renderClientTags();
                });
            });
        },

        _openClientParticipantDialog: function() {
            var existing = document.getElementById("snMRClientDlg");
            if (existing) existing.remove();
            var dlg = document.createElement("div");
            dlg.id = "snMRClientDlg";
            dlg.style.cssText = "position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)";
            dlg.innerHTML = [
                "<div style='background:#fff;border-radius:.625rem;box-shadow:0 .5rem 2rem rgba(0,0,0,.3);width:380px;padding:1.25rem;display:flex;flex-direction:column;gap:.875rem'>",
                "  <div style='font-size:.9375rem;font-weight:700;color:#3b0070'>Adicionar Participante</div>",
                "  <div class='pop-field'><span class='pop-label'>Nome *</span><input class='pop-input' id='snMRCPName' placeholder='Nome completo'/><div class='mr-error-msg' id='snMRCPNameErr'></div></div>",
                "  <div class='pop-field'><span class='pop-label'>E-mail</span><input class='pop-input' id='snMRCPEmail' placeholder='email@empresa.com' type='email'/></div>",
                "  <div style='display:flex;justify-content:flex-end;gap:.5rem'>",
                "    <button class='sn-btn' id='snMRCPCancel'>Cancelar</button>",
                "    <button class='sn-btn primary' id='snMRCPAdd'>Adicionar</button>",
                "  </div>",
                "</div>"
            ].join("");
            document.body.appendChild(dlg);
            var that = this;
            document.getElementById("snMRCPCancel").addEventListener("click", function() { dlg.remove(); });
            dlg.addEventListener("click", function(e) { if (e.target === dlg) dlg.remove(); });
            document.getElementById("snMRCPAdd").addEventListener("click", function() {
                var name  = (document.getElementById("snMRCPName") || {}).value || "";
                var email = (document.getElementById("snMRCPEmail") || {}).value || "";
                if (!name.trim()) { document.getElementById("snMRCPNameErr").textContent = "Nome obrigatório"; return; }
                that._mrClientTags.push({ name: name.trim(), email: email.trim() });
                that._renderClientTags();
                dlg.remove();
            });
            setTimeout(function() { var n = document.getElementById("snMRCPName"); if (n) n.focus(); }, 40);
        },

        _renderSapTags: function(tagsRef, containerId, inputId, dropId) {
            containerId = containerId || "snMRSapTags";
            inputId     = inputId     || "snMRSapInput";
            var container = document.getElementById(containerId);
            if (!container) return;
            var tags = tagsRef || [];
            var input = document.getElementById(inputId);
            container.innerHTML = "";
            var that = this;
            tags.forEach(function(name, i) {
                var tag = document.createElement("span");
                tag.className = "mr-tag";
                tag.innerHTML = _esc(name) + "<button class='mr-tag-del' data-si='" + i + "'>✕</button>";
                tag.querySelector(".mr-tag-del").addEventListener("click", function() {
                    tagsRef.splice(i, 1);
                    that._renderSapTags(tagsRef, containerId, inputId, dropId);
                    that._attachSapTagInput(tagsRef, containerId, inputId, dropId);
                });
                container.appendChild(tag);
            });
            if (!input) {
                input = document.createElement("input");
                input.className = "mr-tag-input";
                input.id = inputId;
                input.placeholder = "Buscar colaborador SAP...";
                input.autocomplete = "off";
            }
            container.appendChild(input);
        },

        _attachSapTagInput: function(tagsRef, containerId, inputId, dropId) {
            containerId = containerId || "snMRSapTags";
            inputId     = inputId     || "snMRSapInput";
            dropId      = dropId      || "snMRSapDrop";
            var input = document.getElementById(inputId);
            var drop  = document.getElementById(dropId);
            if (!input || !drop) return;
            var that = this;
            var focusIdx = -1;

            function getFiltered(q) {
                var existing = tagsRef || [];
                var results = [];
                SAP_PARTICIPANTS.forEach(function(g) {
                    var members = g.members.filter(function(m) {
                        return m.toLowerCase().includes(q) && !existing.includes(m);
                    });
                    if (members.length) results.push({ group: g.group, members: members });
                });
                return results;
            }

            function renderDrop(groups) {
                if (!groups.length) { drop.classList.remove("open"); return; }
                var html = [];
                var idx = 0;
                groups.forEach(function(g) {
                    html.push("<div class='mr-ac-group'>" + g.group + "</div>");
                    g.members.forEach(function(m) {
                        html.push("<div class='mr-ac-item' data-name='" + _esc(m) + "' data-i='" + idx + "'>" + m + "</div>");
                        idx++;
                    });
                });
                drop.innerHTML = html.join("");
                var tagsEl = document.getElementById(containerId);
                if (tagsEl) {
                    var rect = tagsEl.getBoundingClientRect();
                    drop.style.top  = rect.top + "px";
                    drop.style.left = (rect.right + 8) + "px";
                }
                focusIdx = -1;
                drop.classList.add("open");
            }

            // Clone to remove stale listeners
            var newInput = input.cloneNode(true);
            input.parentNode.replaceChild(newInput, input);
            input = newInput;

            var newDrop = drop.cloneNode(false);
            drop.parentNode.replaceChild(newDrop, drop);
            drop = newDrop;

            input.addEventListener("input", function() {
                var q = input.value.trim().toLowerCase();
                if (!q) { drop.classList.remove("open"); return; }
                renderDrop(getFiltered(q));
            });
            drop.addEventListener("mousedown", function(e) {
                var item = e.target.closest("[data-name]");
                if (!item) return;
                e.preventDefault();
                if (!tagsRef.includes(item.dataset.name)) {
                    tagsRef.push(item.dataset.name);
                }
                input.value = "";
                drop.classList.remove("open");
                that._renderSapTags(tagsRef, containerId, inputId, dropId);
                that._attachSapTagInput(tagsRef, containerId, inputId, dropId);
            });
            input.addEventListener("keydown", function(e) {
                var items = drop.querySelectorAll(".mr-ac-item");
                if (e.key === "ArrowDown") { focusIdx = Math.min(focusIdx + 1, items.length - 1); items.forEach(function(it, i) { it.classList.toggle("focused", i === focusIdx); }); e.preventDefault(); }
                else if (e.key === "ArrowUp") { focusIdx = Math.max(focusIdx - 1, 0); items.forEach(function(it, i) { it.classList.toggle("focused", i === focusIdx); }); e.preventDefault(); }
                else if (e.key === "Enter" && focusIdx >= 0 && items[focusIdx]) {
                    tagsRef.push(items[focusIdx].dataset.name); input.value = ""; drop.classList.remove("open");
                    that._renderSapTags(tagsRef, containerId, inputId, dropId);
                    that._attachSapTagInput(tagsRef, containerId, inputId, dropId);
                    e.preventDefault();
                }
                else if (e.key === "Backspace" && input.value === "" && tagsRef.length) {
                    tagsRef.splice(tagsRef.length - 1, 1);
                    that._renderSapTags(tagsRef, containerId, inputId, dropId);
                    that._attachSapTagInput(tagsRef, containerId, inputId, dropId);
                    e.preventDefault();
                }
                else if (e.key === "Escape") { drop.classList.remove("open"); }
            });
            input.addEventListener("blur", function() { setTimeout(function() { drop.classList.remove("open"); }, 150); });
        },

        _validateMRForm: function() {
            var errors = {};
            var title   = (document.getElementById("snMRFTitle")   || {}).value || "";
            var resp    = (document.getElementById("snMRFResp")    || {}).value || "";
            var company = (document.getElementById("snMRFCompany") || {}).value || "";
            var accChip = document.querySelector("#snMRAccStrip .type-chip.selected");
            var accType = accChip ? accChip.dataset.acc : "demand_gen";
            var oppId   = (document.getElementById("snMRFOppId")   || {}).value || "";

            if (!title.trim())   errors.title   = "Título obrigatório";
            if (!resp.trim())    errors.resp    = "Responsável obrigatório";
            if (!company.trim()) errors.company = "Empresa obrigatória";
            if (!accType)        errors.accType = "Selecione o tipo de reunião";
            if (accType === "acceleration" && !oppId.trim()) errors.opp_id = "Opp ID obrigatório para Aceleração";
            if (!this._mrClientTags.length) errors.client_participants = "Ao menos um participante cliente obrigatório";

            // Show errors
            function setErr(id, msg) {
                var el = document.getElementById(id);
                if (el) el.textContent = msg || "";
                var inp = document.getElementById(id.replace("Err", ""));
                if (inp && inp.classList) { msg ? inp.classList.add("mr-error") : inp.classList.remove("mr-error"); }
            }
            setErr("snMRFTitleErr",   errors.title   || "");
            setErr("snMRFRespErr",    errors.resp    || "");
            setErr("snMRFCompanyErr", errors.company || "");
            setErr("snMRFOppIdErr",   errors.opp_id  || "");
            var cpErr = document.getElementById("snMRClientTagsErr");
            if (cpErr) cpErr.textContent = errors.client_participants || "";
            var strip = document.getElementById("snMRMsgStrip");
            if (strip) {
                var errCount = Object.keys(errors).length;
                if (errCount) {
                    strip.textContent = errCount + " campo(s) obrigatório(s) não preenchido(s).";
                    strip.classList.add("visible");
                } else {
                    strip.classList.remove("visible");
                }
            }
            return Object.keys(errors).length === 0;
        },

        _saveMRDialog: function(personId, day, oModel) {
            if (!this._validateMRForm()) return;

            var title   = document.getElementById("snMRFTitle").value.trim();
            var desc    = (document.getElementById("snMRFDesc") || {}).value || "";
            var start   = document.getElementById("snMRFStart").value;
            var end     = document.getElementById("snMRFEnd").value;
            var resp    = document.getElementById("snMRFResp").value.trim();
            var company = document.getElementById("snMRFCompany").value.trim();
            var accChip = document.querySelector("#snMRAccStrip .type-chip.selected");
            var accType = accChip ? accChip.dataset.acc : "demand_gen";
            var oppId   = (document.getElementById("snMRFOppId") || {}).value || "";

            if (toMin(start) >= toMin(end)) {
                var timeStrip = document.getElementById("snMRMsgStrip");
                if (timeStrip) {
                    timeStrip.textContent = "Horário de fim deve ser depois do início.";
                    timeStrip.classList.add("visible");
                }
                return;
            }

            // Block on keynote conflict
            var keynotes = oModel.getProperty("/keynotes") || [];
            var kConflict = this._keynoteConflict(keynotes, start, end);
            if (kConflict) {
                var strip = document.getElementById("snMRMsgStrip");
                if (strip) {
                    strip.textContent = "Conflito com Keynote \"" + kConflict.title + "\" (" +
                        kConflict.start_time.substring(0,5) + "–" + kConflict.end_time.substring(0,5) + "). Horário bloqueado.";
                    strip.classList.add("visible");
                }
                return;
            }

            var people    = oModel.getProperty("/people") || [];
            var personIds = [];

            if (parseInt(personId)) {
                personIds.push(parseInt(personId));
            }

            (this._mrSapTags || []).forEach(function(name) {
                var p = people.find(function(person) { return person.name === name; });
                if (p && personIds.indexOf(p.id) === -1) personIds.push(p.id);
            });

            if (!personIds.length) {
                var respVal = (document.getElementById("snMRFResp") || {}).value || "";
                var pByResp = people.find(function(p) { return p.name === respVal.trim(); });
                if (pByResp) personIds.push(pByResp.id);
            }

            if (!personIds.length) {
                this._showToast(
                    "Nenhum participante SAP identificado. Adicione ao menos um participante da lista.",
                    "warning"
                );
                return;
            }

            var payload = {
                person_ids:          personIds,
                day:                 day,
                title:               title,
                type:                "meeting",
                start_time:          start,
                end_time:            end,
                location:            document.getElementById("snMRFRoom").value,
                meeting_type:        "meeting_room",
                responsible:         resp,
                company:             company,
                acceleration_type:   accType,
                opp_id:              accType === "acceleration" ? oppId.trim() : "",
                description:         desc.trim(),
                client_participants: this._mrClientTags,
                sap_participants:    this._mrSapTags,
                confirmed:           this._ynValue("snMRConfirmedStrip"),
                invites_sent:        this._ynValue("snMRConfirmedStrip") ? this._ynValue("snMRInvitesStrip") : false,
                registered_system:   this._ynValue("snMRRegisteredStrip")
            };

            var that = this;
            var editId = this._mrEditId;

            this._checkConflict(payload, editId).then(function(result) {
                that._confirmConflicts(result.conflicts, function() { that._doMRSave(payload, editId, oModel); });
            }).catch(function() {
                that._doMRSave(payload, editId, oModel);
            });
        },

        _doMRSave: function(payload, editId, oModel) {
            var that = this;
            this._closeMRDialog();
            var url    = editId ? "/api/appointments/" + editId : "/api/appointments";
            var method = editId ? "PUT" : "POST";
            fetch(url, {
                method: method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            }).then(function(r) {
                if (r.status === 422) return r.json().then(function(e) { throw new Error(JSON.stringify(e.errors)); });
                if (!r.ok) throw new Error("HTTP " + r.status);
                return that._refreshAppointments(oModel);
            }).catch(function(err) { that._showToast("Erro ao salvar Meeting Room: " + err.message, "error"); });
        },

        // ── Keynote bands overlay ──

        _renderKeynoteBands: function(keynotes, zoom, oModel) {
            var wrap = document.getElementById("sapnow-grid-wrap");
            if (!wrap) return;
            // Remove previous bands
            wrap.querySelectorAll(".keynote-band").forEach(function(el) { el.remove(); });
            if (!keynotes || !keynotes.length) return;

            var tds = wrap.querySelectorAll("tbody td.td-time");
            if (!tds.length) return;
            var table      = wrap.querySelector("table.pg");
            var tableTop   = table ? table.offsetTop : 0;
            var hourH      = (tds.length >= 2) ? (tds[1].offsetTop - tds[0].offsetTop)
                           : Math.round(72 * (zoom || 100) / 100);

            keynotes.forEach(function(k) {
                var startMin = toMin(k.start_time);
                var endMin   = toMin(k.end_time);
                if (!startMin || endMin <= startMin) return;

                var startHi = Math.floor(startMin / 60) - GRID_START_H;
                var startTd = tds[Math.max(0, startHi)];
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
                    "<span style='font-size:.6875rem;color:#4a2200;margin-right:.25rem'>" +
                        (k.start_time ? k.start_time.substring(0,5) : "") + " – " +
                        (k.end_time   ? k.end_time.substring(0,5)   : "") +
                    "</span>" +
                    "<button class='keynote-band-del' data-action='del' title='Excluir keynote'>✕</button>";

                band.addEventListener("click", function(e) {
                    var btn = e.target.closest("button");
                    if (!btn) return;
                    e.stopPropagation();
                    var action = btn.dataset.action;
                    if (action === "del") {
                        btn.outerHTML =
                            "<span style='font-size:.75rem;color:#aa4400;font-weight:600;margin-right:.25rem'>Excluir?</span>" +
                            "<button class='keynote-band-del' data-action='confirm' style='color:#bb0000;font-weight:700'>✓</button>" +
                            "<button class='keynote-band-del' data-action='cancel'>✕</button>";
                    } else if (action === "confirm") {
                        fetch("/api/keynotes/" + k.id, { method: "DELETE" })
                            .then(function() { return that._refreshKeynotes(oModel); })
                            .catch(function(err) { that._showToast("Erro ao excluir keynote: " + err.message, "error"); });
                    } else if (action === "cancel") {
                        that._renderKeynoteBands(oModel.getProperty("/keynotes") || [], that._zoom, oModel);
                    }
                });

                wrap.appendChild(band);
            });
        },

        _refreshKeynotes: function(oModel) {
            var day = oModel.getProperty("/currentDay") || 1;
            var that = this;
            return fetch("/api/keynotes?day=" + day)
                .then(function(r) { return r.json(); })
                .then(function(data) {
                    oModel.setProperty("/keynotes", data);
                    that._renderKeynoteBands(data, that._zoom, oModel);
                    sap.ui.getCore().getEventBus().publish("sapnow", "mrSaved");
                });
        },

        _openKeynoteDialog: function(oModel) {
            var existing = document.getElementById("snKNDialog");
            if (existing) existing.remove();

            var day = oModel.getProperty("/currentDay") || 1;
            var that = this;

            var dlg = document.createElement("div");
            dlg.id = "snKNDialog";
            dlg.style.cssText = "position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)";
            dlg.innerHTML = [
                "<div style='background:#fff;border-radius:.75rem;box-shadow:0 1rem 3rem rgba(0,0,0,.3);width:440px;max-width:96vw;padding:1.5rem;display:flex;flex-direction:column;gap:1rem'>",
                "  <div style='font-size:.9375rem;font-weight:700;color:#4a2200'>★ Novo Keynote</div>",
                "  <div style='font-size:.8125rem;color:#6a6d70'>Evento bloqueante — aparece em TODAS as colunas e impede novos compromissos no mesmo horário.</div>",
                "  <div class='pop-field'><span class='pop-label'>Título *</span>",
                "    <input class='pop-input' id='snKNTitle' placeholder='Ex.: Opening Keynote — SAP Now Brazil 2026'/>",
                "    <div class='mr-error-msg' id='snKNTitleErr'></div>",
                "  </div>",
                "  <div class='pop-row'>",
                "    <div class='pop-field'><span class='pop-label'>Início</span>",
                "      <input class='pop-input' type='time' step='300' id='snKNStart' value='09:00'/>",
                "    </div>",
                "    <div class='pop-field'><span class='pop-label'>Fim</span>",
                "      <input class='pop-input' type='time' step='300' id='snKNEnd' value='10:00'/>",
                "    </div>",
                "  </div>",
                "  <div style='display:flex;justify-content:flex-end;gap:.5rem'>",
                "    <button class='sn-btn' id='snKNCancel'>Cancelar</button>",
                "    <button class='sn-btn primary' id='snKNSave'>Salvar</button>",
                "  </div>",
                "</div>"
            ].join("");
            document.body.appendChild(dlg);

            document.getElementById("snKNCancel").addEventListener("click", function() { dlg.remove(); });
            dlg.addEventListener("click", function(e) { if (e.target === dlg) dlg.remove(); });
            document.getElementById("snKNSave").addEventListener("click", function() {
                var title = (document.getElementById("snKNTitle") || {}).value || "";
                if (!title.trim()) { document.getElementById("snKNTitleErr").textContent = "Título obrigatório"; return; }
                var start = document.getElementById("snKNStart").value;
                var end   = document.getElementById("snKNEnd").value;
                if (toMin(end) <= toMin(start)) { document.getElementById("snKNTitleErr").textContent = "Fim deve ser depois do início"; return; }
                fetch("/api/keynotes", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ day: day, start_time: start, end_time: end, title: title.trim() })
                }).then(function(r) {
                    if (!r.ok) throw new Error("HTTP " + r.status);
                    dlg.remove();
                    return that._refreshKeynotes(oModel);
                }).catch(function(err) { that._showToast("Erro ao salvar keynote: " + err.message, "error"); });
            });

            setTimeout(function() { var t = document.getElementById("snKNTitle"); if (t) t.focus(); }, 40);
        },

        // ── Conflict check ──

        _keynoteConflict: function(keynotes, start, end) {
            var sMin = toMin(start), eMin = toMin(end);
            return (keynotes || []).find(function(k) {
                return toMin(k.start_time) < eMin && toMin(k.end_time) > sMin;
            }) || null;
        },

        _timeError: function(oModel, start, end) {
            if (!start || !end) return "Preencha início e fim.";
            if (toMin(start) >= toMin(end)) return "Horário de fim deve ser depois do início.";
            var k = this._keynoteConflict(oModel.getProperty("/keynotes"), start, end);
            return k ? "Conflito com Keynote \"" + k.title + "\" (" + k.start_time.substring(0,5) + "–" +
                       k.end_time.substring(0,5) + "). Horário bloqueado." : null;
        },

        _checkConflict: function(payload, excludeId) {
            var pids = payload.person_ids || (payload.person_id ? [payload.person_id] : []);
            return fetch("/api/appointments/check-conflict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    day:        payload.day,
                    start:      payload.start_time,
                    end:        payload.end_time,
                    person_ids: pids,
                    location:   payload.location || "",
                    exclude_event_id: excludeId || null
                })
            }).then(function(r) { return r.json(); });
        },

        _confirmConflicts: function(conflicts, onConfirm) {
            if (!conflicts || !conflicts.length) { onConfirm(); return; }

            var lines = conflicts.map(function(c) {
                var start = c.start ? c.start.substring(0, 5) : "";
                var end   = c.end   ? c.end.substring(0, 5)   : "";
                return "<div style='padding:.25rem 0;border-bottom:1px solid #f0f0f0;font-size:.8125rem'>" +
                    "<span style='font-weight:600'>" + _esc(c.person) + "</span> — " +
                    _esc(c.event_title) + " <span style='color:#8c9ba5'>(" + start + "–" + end + ")</span></div>";
            }).join("");

            var existing = document.getElementById("snConflictDlg");
            if (existing) existing.remove();

            var dlg = document.createElement("div");
            dlg.id = "snConflictDlg";
            dlg.style.cssText = "position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)";
            dlg.innerHTML = [
                "<div style='background:#fff;border-radius:.625rem;box-shadow:0 .5rem 2rem rgba(0,0,0,.3);",
                "width:400px;max-width:96vw;padding:1.25rem;display:flex;flex-direction:column;gap:.875rem'>",
                "<div style='font-size:.9375rem;font-weight:700;color:#e76500'>⚠ Conflito de horário</div>",
                "<div style='font-size:.8125rem;color:#6a6d70'>Os seguintes compromissos serão sobrepostos:</div>",
                "<div style='max-height:160px;overflow-y:auto;border:1px solid #f0f0f0;border-radius:.375rem;padding:.375rem .625rem'>" + lines + "</div>",
                "<div style='display:flex;justify-content:flex-end;gap:.5rem'>",
                "<button class='sn-btn' id='snConflictCancel'>Cancelar</button>",
                "<button class='sn-btn danger' id='snConflictConfirm'>Salvar mesmo assim</button>",
                "</div></div>"
            ].join("");
            document.body.appendChild(dlg);

            document.getElementById("snConflictCancel").addEventListener("click", function() { dlg.remove(); });
            document.getElementById("snConflictConfirm").addEventListener("click", function() { dlg.remove(); onConfirm(); });
            dlg.addEventListener("click", function(e) { if (e.target === dlg) dlg.remove(); });
        },

        _refreshAppointments: function(oModel) {
            var day = oModel.getProperty("/currentDay") || 1;
            var that = this;
            return Promise.all([
                fetch("/api/appointments?day=" + day).then(function(r) { return r.json(); }),
                fetch("/api/keynotes?day=" + day).then(function(r) { return r.json(); })
            ]).then(function(results) {
                oModel.setProperty("/appointments", results[0]);
                oModel.setProperty("/keynotes", results[1]);
                that._renderGrid(oModel, that._zoom);
                sap.ui.getCore().getEventBus().publish("sapnow", "mrSaved");
            });
        }
    });
});
