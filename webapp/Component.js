sap.ui.define(["sap/ui/core/UIComponent", "sap/ui/model/json/JSONModel"], function(UIComponent, JSONModel) {
    "use strict";
    return UIComponent.extend("sapnow.Component", {
        metadata: { manifest: "json" },

        init: function() {
            UIComponent.prototype.init.apply(this, arguments);

            var that = this;

            // Initialize with empty model first so views render
            var oModel = new JSONModel({
                people: [],
                sessions: [],
                appointments: [],
                keynotes: [],
                rooms: [],
                peopleWithAppointments: [],
                currentDay: 1,
                calStartDate: new Date(2026, 8, 9, 8, 0, 0)
            });
            this.setModel(oModel, "agenda");

            Promise.all([
                fetch("/api/people").then(function(r) { return r.json(); }),
                fetch("/api/sessions?day=1").then(function(r) { return r.json(); }),
                fetch("/api/appointments?day=1").then(function(r) { return r.json(); }),
                fetch("/api/keynotes?day=1").then(function(r) { return r.json(); })
            ]).then(function(results) {
                var people = results[0];
                var appointments = results[2];
                var keynotes = results[3];

                var peopleWithAppointments = people.map(function(p) {
                    return {
                        id: p.id,
                        name: p.name,
                        role_group: p.role_group,
                        appointments: appointments.filter(function(a) { return a.person_id === p.id; })
                    };
                });

                oModel.setProperty("/people", people);
                oModel.setProperty("/sessions", results[1]);
                oModel.setProperty("/appointments", appointments);
                oModel.setProperty("/keynotes", keynotes);
                oModel.setProperty("/peopleWithAppointments", peopleWithAppointments);

                // JSONModel.setProperty() não dispara eventos — notificar views diretamente
                sap.ui.getCore().applyChanges();
                var oRoot = that.getRootControl();
                if (oRoot) {
                    var oPessoas = oRoot.byId("viewPessoas");
                    if (oPessoas && oPessoas.getController) {
                        oPessoas.getController()._renderGrid(oModel);
                    }
                    var oSalas = oRoot.byId("viewSalas");
                    if (oSalas && oSalas.getController) {
                        oSalas.getController()._buildRoomsModel(oModel);
                    }
                }
            });
        },

        _buildPeopleWithAppointments: function(oModel) {
            var people = oModel.getProperty("/people") || [];
            var appointments = oModel.getProperty("/appointments") || [];
            var result = people.map(function(p) {
                return {
                    id: p.id,
                    name: p.name,
                    role_group: p.role_group,
                    appointments: appointments.filter(function(a) { return a.person_id === p.id; })
                };
            });
            oModel.setProperty("/peopleWithAppointments", result);
        }
    });
});
