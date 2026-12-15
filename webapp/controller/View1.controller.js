sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "zppmigobatch/model/models",   // <--- 1. ADD THIS IMPORT
    "sap/m/MessageBox",                        // <--- Add this
    "sap/ui/core/format/DateFormat",
    "sap/ui/export/Spreadsheet",       // <--- ADD THIS
    "sap/ui/export/library"
], function (Controller, Filter, FilterOperator, MessageToast, Fragment, models, MessageBox, DateFormat, Spreadsheet, exportLibrary) { // <--- 2. ADD 'models' HERE
    "use strict";

    return Controller.extend("zppmigobatch.controller.View1", {

        onInit: function () {
            var oLocalModel = models.createLocalModel();
            this.getView().setModel(oLocalModel, "local");

            // 1. Read the default values from your model
            var sPlant = oLocalModel.getProperty("/selection/plant");
            var sFromSloc = oLocalModel.getProperty("/selection/fromSloc");

            // 2. If both defaults exist on load, trigger the background fetch!
            if (sPlant && sFromSloc) {
                // We use a tiny timeout to ensure the UI has finished rendering 
                // before we throw a busy indicator on it
                setTimeout(function () {
                    this._fetchBatchesInBackground(sPlant, sFromSloc);
                }.bind(this), 100);
            }
        },

        onSelectionChange: function () {
            var oView = this.getView();
            var sPlant = oView.byId("inputPlant").getValue().trim();
            var sFromSloc = oView.byId("inputFromSloc").getValue().trim();


            if (!sPlant || !sFromSloc) {

                sap.m.MessageToast.show("Please enter both Plant and From Storage Location to load batches.");


                var oLocalModel = oView.getModel("local");
                if (oLocalModel) {
                    oLocalModel.setProperty("/allBatches", []);
                }
                return;
            }


            this._fetchBatchesInBackground(sPlant, sFromSloc);
        },


        onSalesOrderSuggest: function (oEvent) {
            var sTerm = oEvent.getParameter("suggestValue");
            var sPlant = this.getView().byId("inputPlant").getValue();
            var aFilters = [];

            if (!sPlant) {
                MessageToast.show("Please select a Plant first");
                oEvent.getSource().getBinding("suggestionItems").filter([]);
                return;
            }

            aFilters.push(new Filter("Plant", FilterOperator.EQ, sPlant));
            if (sTerm) {
                aFilters.push(new Filter("SalesOrder", FilterOperator.StartsWith, sTerm));
            }
            oEvent.getSource().getBinding("suggestionItems").filter(aFilters);
        },

        onSalesOrderItemSuggest: function (oEvent) {
            var sTerm = oEvent.getParameter("suggestValue");
            var sSalesOrder = this.getView().byId("inputSalesOrder").getValue();
            var aFilters = [];

            if (!sSalesOrder) {
                MessageToast.show("Please select a Sales Order first");
                oEvent.getSource().getBinding("suggestionItems").filter([]);
                return;
            }

            aFilters.push(new Filter("SalesOrder", FilterOperator.EQ, sSalesOrder));
            if (sTerm) {
                aFilters.push(new Filter("SalesOrderItem", FilterOperator.StartsWith, sTerm));
            }
            oEvent.getSource().getBinding("suggestionItems").filter(aFilters);
        },

        // ==========================================
        // 2. VALUE HELP DIALOG LOGIC (F4 Pop-ups)
        // ==========================================
        onPlantValueHelp: function (oEvent) {
            var oView = this.getView();
            if (!this._oPlantDialog) {
                Fragment.load({
                    id: oView.getId(),
                    name: "zppmigobatch.view.PlantVH",
                    controller: this
                }).then(function (oDialog) {
                    this._oPlantDialog = oDialog;
                    oView.addDependent(this._oPlantDialog);
                    this._oPlantDialog.open();
                }.bind(this));
            } else {
                this._oPlantDialog.open();
            }
        },

        onPlantVHConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (oSelectedItem) {
                this.getView().byId("inputPlant").setValue(oSelectedItem.getTitle());
                this.getView().byId("inputSalesOrder").setValue("");
                this.getView().byId("inputSalesOrderItem").setValue("");

                // this._fetchBatchesInBackground();
                this.onSelectionChange();
            }
        },

        onPlantVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var aFilters = [];

            if (sValue) {
                // Search in both Plant ID OR Plant Name
                aFilters.push(new Filter({
                    filters: [
                        new Filter("Plant", FilterOperator.Contains, sValue),
                        new Filter("PlantName", FilterOperator.Contains, sValue)
                    ],
                    and: false
                }));
            }

            // Apply the filter to the dialog's binding
            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        onSalesOrderValueHelp: function (oEvent) {
            var oView = this.getView();
            var sPlant = oView.byId("inputPlant").getValue();

            if (!sPlant) {
                MessageToast.show("Please select a Plant first");
                return;
            }

            if (!this._oSalesOrderDialog) {
                Fragment.load({
                    id: oView.getId(),
                    name: "zppmigobatch.view.SalesOrderVH",
                    controller: this
                }).then(function (oDialog) {
                    this._oSalesOrderDialog = oDialog;
                    oView.addDependent(this._oSalesOrderDialog);
                    var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                    this._oSalesOrderDialog.getBinding("items").filter([oFilter]);
                    this._oSalesOrderDialog.open();
                }.bind(this));
            } else {
                var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                this._oSalesOrderDialog.getBinding("items").filter([oFilter]);
                this._oSalesOrderDialog.open();
            }
        },

        onSalesOrderVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var sPlant = this.getView().byId("inputPlant").getValue();

            // 1. ALWAYS keep the Plant filter active
            var aFilters = [new Filter("Plant", FilterOperator.EQ, sPlant)];

            // 2. Add the search term if the user typed one
            if (sValue) {
                aFilters.push(new Filter("SalesOrder", FilterOperator.Contains, sValue));
            }

            // Apply both filters to the dialog
            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        onSalesOrderVHConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (oSelectedItem) {
                var sSalesOrder = oSelectedItem.getCells()[0].getText();
                this.getView().byId("inputSalesOrder").setValue(sSalesOrder);
                this.getView().byId("inputSalesOrderItem").setValue("");
            }
        },

        onSalesOrderItemValueHelp: function (oEvent) {
            var oView = this.getView();
            var sSalesOrder = oView.byId("inputSalesOrder").getValue();

            if (!sSalesOrder) {
                MessageToast.show("Please select a Sales Order first");
                return;
            }

            if (!this._oItemDialog) {
                Fragment.load({
                    id: oView.getId(),
                    name: "zppmigobatch.view.SalesOrderItemVH",
                    controller: this
                }).then(function (oDialog) {
                    this._oItemDialog = oDialog;
                    oView.addDependent(this._oItemDialog);
                    var oFilter = new Filter("SalesOrder", FilterOperator.EQ, sSalesOrder);
                    this._oItemDialog.getBinding("items").filter([oFilter]);
                    this._oItemDialog.open();
                }.bind(this));
            } else {
                var oFilter = new Filter("SalesOrder", FilterOperator.EQ, sSalesOrder);
                this._oItemDialog.getBinding("items").filter([oFilter]);
                this._oItemDialog.open();
            }
        },

        onItemVHConfirm: function (oEvent) {
    var oSelectedItem = oEvent.getParameter("selectedItem");
    if (oSelectedItem) {
        var oData = oSelectedItem.getBindingContext().getObject();
        var oLocalModel = this.getView().getModel("local");

        oLocalModel.setProperty("/selection/salesOrderItem", oData.SalesOrderItem);
        oLocalModel.setProperty("/selection/material", oData.Material);
        oLocalModel.setProperty("/selection/materialDescription", oData.ProductDescription);
        oLocalModel.setProperty("/selection/salesOrderProductType", oData.ProductType || "");
    }
},

        // ==========================================
        // MANUAL ITEM INPUT CHANGE HANDLER
        // ==========================================
        // ==========================================
        // MANUAL ITEM INPUT CHANGE HANDLER (BACKEND FETCH)
        // ==========================================
        onSalesOrderItemChange: function (oEvent) {
            var oInput = oEvent.getSource();
            var sItemValue = oInput.getValue().trim();
            var oView = this.getView();
            var oLocalModel = oView.getModel("local");
            var oODataModel = oView.getModel(); // Main OData V4 Model

            var sSalesOrder = oLocalModel.getProperty("/selection/salesOrder");

            // 1. Safe cleanup if the user clears the entry field manually
            if (!sItemValue) {
                oLocalModel.setProperty("/selection/material", "");
oLocalModel.setProperty("/selection/materialDescription", "");
oLocalModel.setProperty("/selection/salesOrderProductType", "");
                return;
            }

            // 2. Format inputs to structural ABAP requirements (leading zeros)
            var sPaddedItem = sItemValue.padStart(6, '0');
            var sPaddedOrder = (sSalesOrder || "").trim().padStart(10, '0');

            // Push formatted item value back to sync input control string visual state
            // oLocalModel.setProperty("/selection/salesOrderItem", sPaddedItem);

            if (!sPaddedOrder || sPaddedOrder === "0000000000") {
                sap.m.MessageBox.error("Please enter a valid Sales Order before specifying an item.");
                return;
            }

            // 3. Construct an explicit context path pointing to the matching entity instance
            // Syntactical layout: /ZI_SALESITEM_VH(SalesOrder='0010000071',SalesOrderItem='000010')
            var sContextPath = "/ZI_SALESITEM_VH(SalesOrder='" + sPaddedOrder + "',SalesOrderItem='" + sPaddedItem + "')";

            oView.setBusy(true);

            // Create a single context binding instead of a list binding
            var oContextBinding = oODataModel.bindContext(sContextPath);

            // Execute the network request payload download explicitly
            oContextBinding.requestObject().then(function (oData) {
                oView.setBusy(false);

                if (oData) {
                    // Populate data properties safely upon successful return assignment
                    oLocalModel.setProperty("/selection/material", oData.Material);
oLocalModel.setProperty("/selection/materialDescription", oData.ProductDescription);
oLocalModel.setProperty("/selection/salesOrderProductType", oData.ProductType || "");
                }
            }).catch(function (oError) {
                oView.setBusy(false);

                // Clear out dependent tracking definitions when entries can't map to a DB profile
                oLocalModel.setProperty("/selection/material", "");
                oLocalModel.setProperty("/selection/materialDescription", "");
                oLocalModel.setProperty("/selection/salesOrderProductType", "");

                console.error("Direct fetch failed: ", oError);
                sap.m.MessageToast.show("Invalid item specified for this Sales Order.");
            });
        },

        onItemVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var sSalesOrder = this.getView().byId("inputSalesOrder").getValue();

            // 1. ALWAYS keep the Sales Order filter active
            var aFilters = [new Filter("SalesOrder", FilterOperator.EQ, sSalesOrder)];

            // 2. Add the search term if the user typed one
            if (sValue) {
                aFilters.push(new Filter("SalesOrderItem", FilterOperator.Contains, sValue));
                aFilters.push(new Filter("Material", FilterOperator.Contains, sValue));
                aFilters.push(new Filter("ProductDescription", FilterOperator.Contains, sValue));
            }

            // Apply both filters to the dialog
            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        // ==========================================
        // FROM STORAGE LOCATION LOGIC
        // ==========================================
        onFromSlocSuggest: function (oEvent) {
            var sTerm = oEvent.getParameter("suggestValue");
            var sPlant = this.getView().byId("inputPlant").getValue();
            var aFilters = [];

            if (!sPlant) {
                sap.m.MessageToast.show("Please select a Plant first");
                oEvent.getSource().getBinding("suggestionItems").filter([]);
                return;
            }

            aFilters.push(new Filter("Plant", FilterOperator.EQ, sPlant));
            if (sTerm) {
                aFilters.push(new Filter("StorageLocation", FilterOperator.StartsWith, sTerm));
            }
            oEvent.getSource().getBinding("suggestionItems").filter(aFilters);
        },

        onFromSlocValueHelp: function (oEvent) {
            var oView = this.getView();
            var sPlant = oView.byId("inputPlant").getValue();

            if (!sPlant) {
                sap.m.MessageToast.show("Please select a Plant first");
                return;
            }

            if (!this._oFromSlocDialog) {
                sap.ui.core.Fragment.load({
                    id: oView.getId(),
                    name: "zppmigobatch.view.FromSlocVH", // Ensure this fragment is created
                    controller: this
                }).then(function (oDialog) {
                    this._oFromSlocDialog = oDialog;
                    oView.addDependent(this._oFromSlocDialog);
                    var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                    this._oFromSlocDialog.getBinding("items").filter([oFilter]);
                    this._oFromSlocDialog.open();
                }.bind(this));
            } else {
                var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                this._oFromSlocDialog.getBinding("items").filter([oFilter]);
                this._oFromSlocDialog.open();
            }
        },

        onFromSlocVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var sPlant = this.getView().byId("inputPlant").getValue();
            var aFilters = [new Filter("Plant", FilterOperator.EQ, sPlant)];

            if (sValue) {
                aFilters.push(new Filter({
                    filters: [
                        new Filter("StorageLocation", FilterOperator.Contains, sValue),
                        new Filter("StorageLocationName", FilterOperator.Contains, sValue)
                    ],
                    and: false
                }));
            }
            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        onFromSlocVHConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (oSelectedItem) {
                var sSloc = oSelectedItem.getCells()[1].getText();
                this.getView().byId("inputFromSloc").setValue(sSloc);

                // Trigger the background fetch since From Sloc changed
                this.onSelectionChange();
            }
        },

        // ==========================================
        // TO STORAGE LOCATION LOGIC
        // ==========================================
        onToSlocSuggest: function (oEvent) {
            var sTerm = oEvent.getParameter("suggestValue");
            var sPlant = this.getView().byId("inputPlant").getValue();
            var aFilters = [];

            if (!sPlant) {
                sap.m.MessageToast.show("Please select a Plant first");
                oEvent.getSource().getBinding("suggestionItems").filter([]);
                return;
            }

            aFilters.push(new Filter("Plant", FilterOperator.EQ, sPlant));
            if (sTerm) {
                aFilters.push(new Filter("StorageLocation", FilterOperator.StartsWith, sTerm));
            }
            oEvent.getSource().getBinding("suggestionItems").filter(aFilters);
        },

        onToSlocValueHelp: function (oEvent) {
            var oView = this.getView();
            var sPlant = oView.byId("inputPlant").getValue();

            if (!sPlant) {
                sap.m.MessageToast.show("Please select a Plant first");
                return;
            }

            if (!this._oToSlocDialog) {
                sap.ui.core.Fragment.load({
                    id: oView.getId(),
                    name: "zppmigobatch.view.ToSlocVH", // Ensure this fragment is created
                    controller: this
                }).then(function (oDialog) {
                    this._oToSlocDialog = oDialog;
                    oView.addDependent(this._oToSlocDialog);
                    var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                    this._oToSlocDialog.getBinding("items").filter([oFilter]);
                    this._oToSlocDialog.open();
                }.bind(this));
            } else {
                var oFilter = new Filter("Plant", FilterOperator.EQ, sPlant);
                this._oToSlocDialog.getBinding("items").filter([oFilter]);
                this._oToSlocDialog.open();
            }
        },

        onToSlocVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var sPlant = this.getView().byId("inputPlant").getValue();
            var aFilters = [new Filter("Plant", FilterOperator.EQ, sPlant)];

            if (sValue) {
                aFilters.push(new Filter({
                    filters: [
                        new Filter("StorageLocation", FilterOperator.Contains, sValue),
                        new Filter("StorageLocationName", FilterOperator.Contains, sValue)
                    ],
                    and: false
                }));
            }
            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        onToSlocVHConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (oSelectedItem) {
                var sSloc = oSelectedItem.getCells()[1].getText();
                this.getView().byId("inputToSloc").setValue(sSloc);
            }
        },

        // ==========================================
        // BACKGROUND CACHE LOGIC
        // ==========================================
        _fetchBatchesInBackground: async function (sPlant, sFromSloc) {
            var oView = this.getView();
            var oModel = oView.getModel();

            console.log("Attempting fetch...", sPlant, sFromSloc);

            var aFilters = [
                new Filter("Plant", FilterOperator.EQ, sPlant),
                new Filter("StorageLocation", FilterOperator.EQ, sFromSloc)
            ];

            var mParameters = {
                "$select": "Batch,Plant,StorageLocation,Material,ProductType,ProductDescription,QTY,MaterialBaseUnit"
            };

            var oListBinding = oModel.bindList("/ZI_GET_BATCHES", null, null, aFilters, mParameters);

            var aAllBatches = [];
            var iStart = 0;
            var iPageSize = 500;
            var bContinue = true;

            try {
                while (bContinue) {
                    let aContexts = await oListBinding.requestContexts(iStart, iPageSize);
                    let aPageData = aContexts.map(function (oContext) {
                        return oContext.getObject();
                    });

                    aAllBatches = aAllBatches.concat(aPageData);

                    console.log("Fetched page:", iStart, aPageData.length);

                    if (aPageData.length < iPageSize) {
                        bContinue = false;
                    } else {
                        iStart += iPageSize;
                    }
                }

                console.log("Fetched batches:", aAllBatches);
                oView.getModel("local").setProperty("/allBatches", aAllBatches);
                sap.m.MessageToast.show("Scanner Ready: Loaded " + aAllBatches.length + " batches for this order.");
            } catch (oError) {
                console.error("Fetch failed:", oError);
                sap.m.MessageToast.show("Failed to load background batches.");
            }
        },


        // ==========================================
        // SCAN VALIDATION & APPEND LOGIC
        // ==========================================
        // ==========================================
        // SCAN VALIDATION & APPEND LOGIC (MULTI-BATCH)
        // ==========================================
        onAddBatch: function (oEvent) {
    var oView = this.getView();
    var oInput = oView.byId("batchInput");

    var sInputValue = oInput.getValue().trim();
    var oLocalModel = oView.getModel("local");

    var retainFocus = function () {
        setTimeout(function () {
            oInput.focus();
        }, 100);
    };

    if (!sInputValue) {
        sap.m.MessageToast.show("Please enter or scan a batch.");
        retainFocus();
        return;
    }

    var aRestrictedBatchTypes = ["ZFGF", "ZFGP", "FERT"];

    // Header Sales Order / Item / Material values
    var sHeaderSO = (oView.byId("inputSalesOrder").getValue() || "").trim();
    var sHeaderSOItem = (oView.byId("inputSalesOrderItem").getValue() || "").trim();
    var sHeaderMaterial = (oLocalModel.getProperty("/selection/material") || "").trim();

    // Pad to ABAP lengths (10 for SalesOrder, 6 for SalesOrderItem) for reliable comparison
    var sPaddedHeaderSO = sHeaderSO ? sHeaderSO.padStart(10, "0") : "";
    var sPaddedHeaderSOItem = sHeaderSOItem ? sHeaderSOItem.padStart(6, "0") : "";

    var aAllBatches = oLocalModel.getProperty("/allBatches") || [];
    var aScanned = oLocalModel.getProperty("/scannedBatches") || [];

    var aInputBatches = sInputValue.split(/\s+/);

    var iAddedCount = 0;
    var aNotFound = [];
    var aDuplicates = [];
    var aHeaderMismatch = [];

    aInputBatches.forEach(function (sScannedBatch) {
        if (!sScannedBatch) { return; }

        // 1. Find batch in background cache
        var oFoundBatch = aAllBatches.find(function (b) {
            return b.Batch === sScannedBatch;
        });

        if (!oFoundBatch) {
            aNotFound.push(sScannedBatch);
            return;
        }

        // 2. Check INPUT BATCH's ProductType
        var sBatchProductType = (oFoundBatch.ProductType || "").trim();
        var bRequiresHeaderCheck = aRestrictedBatchTypes.indexOf(sBatchProductType) !== -1;

        if (bRequiresHeaderCheck) {
            // Header Sales Order & Item must be provided when batch is ZFGF / ZFGP / FERT
            if (!sPaddedHeaderSO || !sPaddedHeaderSOItem) {
                aHeaderMismatch.push(sScannedBatch + " (Header SO/Item required for " + sBatchProductType + ")");
                return;
            }

            // Compare against header SO Item (Material match and/or SDDocument/SDDocumentItem match)
            var sBatchSO = (oFoundBatch.SDDocument || "").trim().padStart(10, "0");
            var sBatchSOItem = (oFoundBatch.SDDocumentItem || "").trim().padStart(6, "0");
            var sBatchMaterial = (oFoundBatch.Material || "").trim();

            // NOTE: Because ZI_GET_BATCHES filters InventorySpecialStockType = '',
            // SDDocument/SDDocumentItem on unrestricted stock is typically blank unless
            // matched via the SO Item's Material. Check Material (and SO/Item if populated):
            var bMaterialMatches = !sHeaderMaterial || sBatchMaterial === sHeaderMaterial;
            var bSdDocMatches = !oFoundBatch.SDDocument ||
                (sBatchSO === sPaddedHeaderSO && sBatchSOItem === sPaddedHeaderSOItem);

            if (!bMaterialMatches || !bSdDocMatches) {
                aHeaderMismatch.push(sScannedBatch);
                return;
            }
        }

        // 3. Check duplicate in already scanned table
        var bAlreadyScanned = aScanned.some(function (b) {
            return b.batch === sScannedBatch;
        });

        if (bAlreadyScanned) {
            aDuplicates.push(sScannedBatch);
            return;
        }

        // 4. Add valid batch
        aScanned.push({
            batch: oFoundBatch.Batch,
            material: oFoundBatch.Material,
            description: oFoundBatch.ProductDescription,
            productType: oFoundBatch.ProductType,
            qty: oFoundBatch.QTY,
            uom: oFoundBatch.MaterialBaseUnit
        });

        iAddedCount++;
    });

    if (iAddedCount > 0) {
        oLocalModel.setProperty("/scannedBatches", aScanned);

        if (this._calculateTotalYield) {
            this._calculateTotalYield();
        }
    }

    var sMessage = "";
    if (iAddedCount > 0) {
        sMessage += "Added " + iAddedCount + " batch(es). ";
    }
    if (aNotFound.length > 0) {
        sMessage += "\nBatches Not Found or have 0 Quantity: " + aNotFound.join(", ") + ".";
    }
    if (aHeaderMismatch.length > 0) {
        sMessage += "\nBatches do not match Header SO Item: " + aHeaderMismatch.join(", ") + ".";
    }
    if (aDuplicates.length > 0) {
        sMessage += "\nBatches Already Added: " + aDuplicates.join(", ") + ".";
    }

    if (aNotFound.length > 0 || aHeaderMismatch.length > 0 || aDuplicates.length > 0) {
        sap.m.MessageBox.warning(sMessage.trim());
    } else {
        sap.m.MessageToast.show(sMessage.trim());
    }

    oInput.setValue("");
    retainFocus();
},

        // ==========================================
        // DELETE SELECTED BATCHES
        // ==========================================
        onDeleteBatch: function (oEvent) {
            var oView = this.getView();
            var oTable = oView.byId("batchesTable");
            var oLocalModel = oView.getModel("local");


            var aSelectedContexts = oTable.getSelectedContexts();


            if (aSelectedContexts.length === 0) {
                sap.m.MessageToast.show("Please select at least one batch to delete.");
                return;
            }


            var aScannedBatches = oLocalModel.getProperty("/scannedBatches") || [];


            var aSelectedObjects = aSelectedContexts.map(function (oContext) {
                return oContext.getObject();
            });

            // remainingBatches will contain only those batches that were NOT selected for deletion
            var aRemainingBatches = aScannedBatches.filter(function (oBatch) {
                return aSelectedObjects.indexOf(oBatch) === -1;
            });

            // 6. Push the new, smaller array back to the model
            oLocalModel.setProperty("/scannedBatches", aRemainingBatches);

            // 7. Clear the checkboxes so they don't stay ghost-selected
            oTable.removeSelections(true);

            this._calculateTotalYield();
            sap.m.MessageToast.show(aSelectedContexts.length + " batch(es) deleted.");
        },

        _calculateTotalYield: function () {
            var oLocalModel = this.getView().getModel("local");
            var aScannedBatches = oLocalModel.getProperty("/scannedBatches") || [];
            var fTotalQty = 0;

            // Loop through all scanned batches and sum the quantity
            aScannedBatches.forEach(function (oBatch) {
                // Parse float to ensure mathematical addition, not string concatenation
                fTotalQty += parseFloat(oBatch.qty) || 0;
            });

            // Set the total back to the model, rounded to 2 decimal places (optional)
            oLocalModel.setProperty("/selection/yieldQty", fTotalQty.toFixed(3));
        },

        // ==========================================
        // FOOTER BUTTON ACTIONS
        // ==========================================

        onNew: function () {
            // Logic to clear the screen for a new entry
            var oLocalModel = this.getView().getModel("local");

            // Clear the scanned batches array
            oLocalModel.setProperty("/scannedBatches", []);

            // Reset the selection inputs if needed
            oLocalModel.setProperty("/selection/plant", "1200");
            oLocalModel.setProperty("/selection/salesOrder", "");
            oLocalModel.setProperty("/selection/salesOrderItem", "");
            oLocalModel.setProperty("/selection/remark", "");
            oLocalModel.setProperty("/selection/fromSloc", "1201");
            oLocalModel.setProperty("/selection/toSloc", "1210");
            sap.m.MessageToast.show("Screen cleared for new entry.");
        },

        // onCancel: function () {
        //     // Logic to cancel the current operation (e.g., navigate back)
        //     sap.m.MessageToast.show("Operation cancelled.");
        // },

        // ==========================================
        // SUBMIT TO BACKEND
        // ==========================================
        onSubmit: function () {
            var oView = this.getView();
            var oLocalModel = oView.getModel("local");
            var oODataModel = oView.getModel(); // Your primary OData V4 Model

            // 1. Get Data from Local Model
            var oSelection = oLocalModel.getProperty("/selection");
            var aScannedBatches = oLocalModel.getProperty("/scannedBatches") || [];

            // ==========================================
            // 2. VALIDATION
            // ==========================================
            if (!oSelection.plant || !oSelection.salesOrder || !oSelection.salesOrderItem ||
                !oSelection.fromSloc || !oSelection.toSloc || !oSelection.postingDate) {

                MessageBox.error("Please fill in all mandatory Order Details and Storage Details before submitting.");
                return;
            }

            if (aScannedBatches.length === 0) {
                MessageBox.error("Please scan at least one batch into the Batch Details table.");
                return;
            }

            // ==========================================
            // 3. FORMATTING THE PAYLOAD
            // ==========================================
            var oDateFormat = DateFormat.getDateInstance({ pattern: "yyyy-MM-dd" });
            var sFormattedDate = oDateFormat.format(oSelection.postingDate);
            var sSalesOrder = oSelection.salesOrder.padStart(10, '0');
            var sSalesOrderItem = oSelection.salesOrderItem.padStart(6, '0');

            var aItemsPayload = aScannedBatches.map(function (oBatch) {
                return {
                    "Material": oBatch.material,
                    "Qty": String(oBatch.qty),
                    "Unit": oBatch.uom,
                    "Batch": oBatch.batch
                };
            });

            var oPayload = {
                "Salesorder": sSalesOrder,
                "Salesorderitem": sSalesOrderItem,
                "Plant": oSelection.plant,
                "PostingDate": sFormattedDate,
                "StorlocFrom": oSelection.fromSloc,
                "StorlocTo": oSelection.toSloc,
                "Remark": oSelection.remark || "",
                "_Item": aItemsPayload
            };

            // ==========================================
            // 4. ODATA V4 POST REQUEST
            // ==========================================
            oView.setBusy(true);

            var oListBinding = oODataModel.bindList("/ZC_MIGO_HD");
            var oContext = oListBinding.create(oPayload);

            oContext.created().then(function () {
                oView.setBusy(false);

                // Fetch the returned fields from SAP
                var sMatDoc = oContext.getProperty("MatDoc");
                var sMess = oContext.getProperty("Mess"); // Fetch backend message if available

                // THE FIX: Check if we actually got a Material Document
                if (sMatDoc && sMatDoc.trim() !== "") {
                    // SUCCESS PATH
                    var sMessage = "Material Document " + sMatDoc + " created successfully!";
                    MessageBox.success(sMessage, {
                        onClose: function () {
                            // Automatically clear the screen after success
                            oLocalModel.setProperty("/scannedBatches", []);
                            oLocalModel.setProperty("/selection/plant", "1200");
                            oLocalModel.setProperty("/selection/salesOrder", "");
                            oLocalModel.setProperty("/selection/salesOrderItem", "");
                            oLocalModel.setProperty("/selection/fromSloc", "1201");
                            oLocalModel.setProperty("/selection/toSloc", "1210");
                            oLocalModel.setProperty("/selection/remark", "");

                            // Put cursor back at the plant
                            var oPlantInput = oView.byId("inputPlant");
                            if (oPlantInput) {
                                oPlantInput.focus();
                            }
                        }
                    });
                } else {
                    // ERROR PATH: The HTTP call worked, but the ABAP BAPI failed!
                    var sBackendError = sMess ? sMess : "Backend failed to generate a Material Document.";
                    MessageBox.error("SAP Business Error: \n\n" + sBackendError);
                }

            }).catch(function (oError) {
                oView.setBusy(false);

                // Network or Framework Error
                var sErrorMsg = "Failed to post Material Document due to a network/server error.";
                if (oError && oError.message) {
                    sErrorMsg = oError.message;
                }
                MessageBox.error(sErrorMsg);
            });
        },

        // ==========================================
        // EXPORT TO EXCEL LOGIC
        // ==========================================
        onExportExcel: function () {
            var oView = this.getView();
            var oLocalModel = oView.getModel("local");
            var aScannedBatches = oLocalModel.getProperty("/scannedBatches");

            // 1. Check if there is actually data to export
            if (!aScannedBatches || aScannedBatches.length === 0) {
                sap.m.MessageToast.show("There are no scanned batches to export.");
                return;
            }

            // 2. Fetch the column configuration
            var aCols = this._createColumnConfig();

            // 3. Configure the Excel document settings
            var oSettings = {
                workbook: {
                    columns: aCols,
                    hierarchyLevel: 'Level'
                },
                dataSource: aScannedBatches,      // Feed it our local JSON array
                fileName: 'Scanned_Batches.xlsx', // Name of the downloaded file
                worker: false                     // Set to false for local JSON data
            };

            // 4. Build and download the spreadsheet
            var oSheet = new Spreadsheet(oSettings);
            oSheet.build().finally(function () {
                oSheet.destroy();
            });
        },

        // Helper function to define Excel columns
        _createColumnConfig: function () {
            var EdmType = exportLibrary.EdmType;

            return [
                {
                    label: 'Batch Number',
                    property: 'batch',
                    type: EdmType.String
                },
                {
                    label: 'Material',
                    property: 'material',
                    type: EdmType.String
                },
                {
                    label: 'Description',
                    property: 'description',
                    type: EdmType.String
                },
                {
                    label: 'Quantity',
                    property: 'qty',
                    type: EdmType.Number
                },
                {
                    label: 'Unit of Measure',
                    property: 'uom',
                    type: EdmType.String
                }
            ];
        },
    });
});