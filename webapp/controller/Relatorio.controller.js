sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sapnow/model/formatter"
], function(Controller, MessageBox, MessageToast, formatter) {
    "use strict";

    return Controller.extend("sapnow.controller.Relatorio", {
        formatter: formatter,

        onInit: function() {
            sap.ui.getCore().getEventBus().subscribe(
                "sapnow", "mrSaved", this._onMRSaved, this
            );
        },

        onExit: function() {
            sap.ui.getCore().getEventBus().unsubscribe(
                "sapnow", "mrSaved", this._onMRSaved, this
            );
        },

        _onMRSaved: function() {
            // Model already updated — table binding refreshes automatically
        },

        onEditMR: function(oEvent) {
            var oCtx  = oEvent.getSource().getParent().getParent().getBindingContext("agenda");
            var data  = oCtx.getObject();
            var oRoot = this.getOwnerComponent().getRootControl();
            var oPessoas = oRoot ? oRoot.byId("viewPessoas") : null;
            if (!oPessoas || !oPessoas.getController) return;
            var ctrl = oPessoas.getController();
            var slot = data.start_time ? data.start_time.substring(0, 5) : "09:00";
            var oModel = this.getOwnerComponent().getModel("agenda");
            var people = oModel.getProperty("/people") || [];
            var person = people.find(function(p) { return p.id === data.person_id; });
            ctrl._openMRDialog(null, slot, data.person_id, person ? person.name : "", oModel, {
                editId: data.id,
                title: data.title,
                description: data.description,
                start_time: slot,
                end_time: data.end_time ? data.end_time.substring(0, 5) : "",
                location: data.location || "",
                responsible: data.responsible,
                company: data.company,
                acceleration_type: data.acceleration_type,
                opp_id: data.opp_id,
                client_participants: data.client_participants || [],
                sap_participants: data.sap_participants || [],
                confirmed: data.confirmed || false,
                invites_sent: data.invites_sent || false,
                registered_system: data.registered_system || false
            });
        },

        onDeleteMR: function(oEvent) {
            var oCtx  = oEvent.getSource().getParent().getParent().getBindingContext("agenda");
            var data  = oCtx.getObject();
            var that  = this;
            MessageBox.confirm("Excluir Meeting Room \"" + data.title + "\"?", {
                onClose: function(sAction) {
                    if (sAction !== "OK") return;
                    fetch("/api/appointments/" + data.id, { method: "DELETE" })
                        .then(function(r) {
                            if (!r.ok) throw new Error("HTTP " + r.status);
                            var oModel = that.getOwnerComponent().getModel("agenda");
                            var appts = (oModel.getProperty("/appointments") || []).filter(function(a) { return a.id !== data.id; });
                            oModel.setProperty("/appointments", appts);
                            MessageToast.show("Meeting Room excluído.");
                        }).catch(function(err) {
                            MessageBox.error("Erro ao excluir: " + err.message);
                        });
                }
            });
        }
    });
});
