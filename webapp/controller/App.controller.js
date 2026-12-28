sap.ui.define(["sap/ui/core/mvc/Controller"],
function(Controller) {
    "use strict";
    return Controller.extend("sapnow.controller.App", {

        onTabSelect: function(oEvent) {
            var sKey = oEvent.getParameter("key");
            var mViews = { pessoas: "viewPessoas", salas: "viewSalas", relatorio: "viewRelatorio" };
            Object.keys(mViews).forEach(function(key) {
                this.byId(mViews[key]).setVisible(key === sKey);
            }.bind(this));
            if (sKey === "salas") {
                var oSalas = this.byId("viewSalas");
                var oSalasCtrl = oSalas && oSalas.getController && oSalas.getController();
                if (oSalasCtrl && oSalasCtrl._renderGrid) {
                    var oModel = this.getOwnerComponent().getModel("agenda");
                    var zoom = parseInt(localStorage.getItem("sapnow_zoom") || "100");
                    setTimeout(function() { oSalasCtrl._renderGrid(oModel, zoom); }, 50);
                }
            }
        },

        onNovoCompromisso: function() {
            var oPessoas = this.byId("viewPessoas");
            if (oPessoas && oPessoas.getController) {
                oPessoas.getController().onNewAppointmentFromToolbar(
                    this.getOwnerComponent().getModel("agenda")
                );
            }
        },

        onNovoKeynote: function() {
            var oPessoas = this.byId("viewPessoas");
            if (oPessoas && oPessoas.getController) {
                oPessoas.getController().onNewKeynoteFromToolbar(
                    this.getOwnerComponent().getModel("agenda")
                );
            }
        },

        onExport: function() {
            window.location.href = "/api/export";
        },

        onZoomChange: function(oEvent) {
            var zoom = oEvent.getParameter("value");
            localStorage.setItem("sapnow_zoom", zoom);
            var oModel = this.getOwnerComponent().getModel("agenda");

            var oPessoas = this.byId("viewPessoas");
            if (oPessoas && oPessoas.getController) {
                oPessoas.getController()._renderGrid(oModel, zoom);
            }

            var oSalas = this.byId("viewSalas");
            if (oSalas && oSalas.getController) {
                var oSalasCtrl = oSalas.getController();
                if (oSalasCtrl._renderGrid) oSalasCtrl._renderGrid(oModel, zoom);
            }
        },

        onDayChange: function(oEvent) {
            var sDay = oEvent.getParameter("item").getKey();
            var oModel = this.getOwnerComponent().getModel("agenda");
            var that = this;

            Promise.all([
                fetch("/api/sessions?day=" + sDay).then(r => r.json()),
                fetch("/api/appointments?day=" + sDay).then(r => r.json()),
                fetch("/api/keynotes?day=" + sDay).then(r => r.json())
            ]).then(function(results) {
                var sessions = results[0];
                var appointments = results[1];
                var keynotes = results[2];
                var people = oModel.getProperty("/people") || [];
                var peopleWithAppointments = people.map(function(p) {
                    return {
                        id: p.id,
                        name: p.name,
                        role_group: p.role_group,
                        appointments: appointments.filter(function(a) { return a.person_id === p.id; })
                    };
                });
                oModel.setProperty("/sessions", sessions);
                oModel.setProperty("/appointments", appointments);
                oModel.setProperty("/keynotes", keynotes);
                oModel.setProperty("/currentDay", parseInt(sDay));
                oModel.setProperty("/peopleWithAppointments", peopleWithAppointments);
                var baseDate = new Date(2026, 8, sDay === "1" ? 9 : 10, 8, 0, 0);
                oModel.setProperty("/calStartDate", baseDate);

                var oPessoas = that.byId("viewPessoas");
                if (oPessoas) {
                    var savedZoom = parseInt(localStorage.getItem("sapnow_zoom") || "100");
                    oPessoas.getController()._renderGrid(oModel, savedZoom);
                }
                var oSalas = that.byId("viewSalas");
                if (oSalas) {
                    var oSalasCtrl = oSalas.getController();
                    var salasMethod = oSalasCtrl._renderGrid || oSalasCtrl._buildRoomsModel;
                    if (salasMethod) salasMethod.call(oSalasCtrl, oModel);
                }
            });
        }
    });
});
