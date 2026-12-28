sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/Fragment",
    "sapnow/model/formatter"
], function(Controller, JSONModel, Filter, FilterOperator, MessageToast, MessageBox, Fragment, formatter) {
    "use strict";

    return Controller.extend("sapnow.controller.Editor", {
        formatter: formatter,
        _editingId: null,

        onInit: function() {
            this.getView().setModel(new JSONModel({
                title: "",
                filteredPeople: [],
                person_ids: [],
                title_field: "",
                type: "meeting",
                day: "1",
                start_time: "09:00",
                end_time: "10:00",
                location: "Meeting Room",
                notes: "",
                showLocationToggle: true,
                showLocationInput: false
            }), "dialog");

            var oAgenda = this.getOwnerComponent().getModel("agenda");
            this._refreshFilteredPeople(oAgenda, "");
            oAgenda.attachPropertyChange(function(oEvent) {
                if (oEvent.getParameter("path") === "/people") {
                    var sRole = this._getSelectedRole();
                    this._refreshFilteredPeople(oAgenda, sRole);
                }
            }, this);
        },

        _getSelectedRole: function() {
            var oSel = this.byId && this.byId("selRoleGroup");
            return oSel ? oSel.getSelectedKey() : "";
        },

        _refreshFilteredPeople: function(oAgenda, sRole) {
            var people = oAgenda.getProperty("/people") || [];
            var filtered = sRole ? people.filter(function(p) { return p.role_group === sRole; }) : people;
            this.getView().getModel("dialog").setProperty("/filteredPeople", filtered);
        },

        personName: function(personId) {
            var people = this.getOwnerComponent().getModel("agenda").getProperty("/people") || [];
            var p = people.find(function(x) { return x.id === personId; });
            return p ? p.name : String(personId || "");
        },

        onRoleGroupChange: function(oEvent) {
            var sRole = oEvent.getParameter("selectedItem").getKey();
            var oAgenda = this.getOwnerComponent().getModel("agenda");
            this._refreshFilteredPeople(oAgenda, sRole);
            this.getView().getModel("dialog").setProperty("/person_ids", []);
        },

        onTypeChange: function(oEvent) {
            var sType = oEvent.getParameter("selectedItem").getKey();
            var oDialogModel = this.getView().getModel("dialog");
            var isMeeting = sType === "meeting";
            oDialogModel.setProperty("/showLocationToggle", isMeeting);
            oDialogModel.setProperty("/showLocationInput", !isMeeting);
            if (isMeeting) {
                oDialogModel.setProperty("/location", "Meeting Room");
            } else {
                oDialogModel.setProperty("/location", "");
            }
        },

        _openDialog: function(data) {
            var oView = this.getView();
            var oDialogModel = this.getView().getModel("dialog");
            oDialogModel.setData(data);

            var oAgenda = this.getOwnerComponent().getModel("agenda");
            var sRole = data._roleFilter || "";
            this._refreshFilteredPeople(oAgenda, sRole);

            if (!this._pDialog) {
                this._pDialog = Fragment.load({
                    id: oView.getId(),
                    name: "sapnow.fragment.AppointmentDialog",
                    controller: this
                }).then(function(oDialog) {
                    oView.addDependent(oDialog);
                    return oDialog;
                });
            }
            this._pDialog.then(function(oDialog) { oDialog.open(); });
        },

        onNewAppointment: function() {
            this._editingId = null;
            var day = this.getOwnerComponent().getModel("agenda").getProperty("/currentDay") || 1;
            this._openDialog({
                title: "Novo Compromisso",
                filteredPeople: [],
                person_ids: [],
                title_field: "",
                type: "meeting",
                day: String(day),
                start_time: "09:00",
                end_time: "10:00",
                location: "Meeting Room",
                notes: "",
                showLocationToggle: true,
                showLocationInput: false,
                _roleFilter: ""
            });
        },

        onEditAppointment: function(oEvent) {
            var oCtx = oEvent.getSource().getParent().getParent().getBindingContext("agenda");
            var data = oCtx.getObject();
            this._editingId = data.id;
            var isMeeting = data.type === "meeting";
            this._openDialog({
                title: "Editar Compromisso",
                filteredPeople: [],
                person_ids: [String(data.person_id)],
                title_field: data.title,
                type: data.type,
                day: String(data.day),
                start_time: formatter.timeStr(data.start_time),
                end_time:   formatter.timeStr(data.end_time),
                location:   data.location || (isMeeting ? "Meeting Room" : ""),
                notes:      data.notes || "",
                showLocationToggle: isMeeting,
                showLocationInput: !isMeeting,
                _roleFilter: ""
            });
        },

        onDeleteAppointment: function(oEvent) {
            var oCtx = oEvent.getSource().getParent().getParent().getBindingContext("agenda");
            var data = oCtx.getObject();
            var that = this;
            MessageBox.confirm("Excluir \"" + data.title + "\"?", {
                onClose: function(sAction) {
                    if (sAction !== "OK") return;
                    fetch("/api/appointments/" + data.id, { method: "DELETE" })
                        .then(function(r) {
                            if (!r.ok) throw new Error("HTTP " + r.status);
                            var oModel = that.getOwnerComponent().getModel("agenda");
                            var appts = oModel.getProperty("/appointments").filter(function(a) { return a.id !== data.id; });
                            oModel.setProperty("/appointments", appts);
                            MessageToast.show("Compromisso excluído.");
                        }).catch(function(err) {
                            MessageBox.error("Erro ao excluir: " + err.message);
                        });
                }
            });
        },

        onSaveAppointment: function() {
            var d = this.getView().getModel("dialog").getData();
            var personIds = d.person_ids || [];
            if (!d.title_field || !personIds.length || !d.start_time || !d.end_time) {
                MessageToast.show("Preencha os campos obrigatórios.");
                return;
            }

            var that = this;
            var oModel = this.getOwnerComponent().getModel("agenda");

            if (this._editingId) {
                // Edit: single person, use existing endpoint
                var payload = {
                    person_id:  parseInt(personIds[0]),
                    title:      d.title_field,
                    type:       d.type,
                    day:        parseInt(d.day),
                    start_time: d.start_time,
                    end_time:   d.end_time,
                    location:   d.location,
                    notes:      d.notes
                };
                fetch("/api/appointments/" + this._editingId, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                }).then(function(r) {
                    if (!r.ok) throw new Error("HTTP " + r.status);
                    return r.json();
                }).then(function(saved) {
                    var appts = oModel.getProperty("/appointments");
                    oModel.setProperty("/appointments", appts.map(function(a) { return a.id === saved.id ? saved : a; }));
                    that._pDialog.then(function(oDialog) { oDialog.close(); });
                    MessageToast.show("Compromisso salvo.");
                }).catch(function(err) {
                    MessageBox.error("Erro ao salvar: " + err.message);
                });
            } else {
                // New: create one appointment per selected person
                var promises = personIds.map(function(pid) {
                    return fetch("/api/appointments", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            person_id:  parseInt(pid),
                            title:      d.title_field,
                            type:       d.type,
                            day:        parseInt(d.day),
                            start_time: d.start_time,
                            end_time:   d.end_time,
                            location:   d.location,
                            notes:      d.notes
                        })
                    }).then(function(r) {
                        if (!r.ok) throw new Error("HTTP " + r.status);
                        return r.json();
                    });
                });
                Promise.all(promises).then(function(saved) {
                    var appts = oModel.getProperty("/appointments").concat(saved);
                    oModel.setProperty("/appointments", appts);
                    that._pDialog.then(function(oDialog) { oDialog.close(); });
                    MessageToast.show(saved.length + " compromisso(s) criado(s).");
                }).catch(function(err) {
                    MessageBox.error("Erro ao criar: " + err.message);
                });
            }
        },

        onCancelDialog: function() {
            this._pDialog.then(function(oDialog) { oDialog.close(); });
        },

        onFilterChange: function(oEvent) {
            var key = oEvent.getParameter("selectedItem").getKey();
            var oBinding = this.byId("tblAppointments").getBinding("items");
            if (key === "all") {
                oBinding.filter([]);
            } else {
                oBinding.filter([new Filter("person_id", FilterOperator.EQ, parseInt(key))]);
            }
        }
    });
});
