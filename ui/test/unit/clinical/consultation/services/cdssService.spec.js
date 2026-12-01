describe('cdssService', function () {
    var consultationDataMock = {
        patient: {
            uuid: 'patient_uuid_here'
        },
        conditions: [
            {
                uuid: 'condition_uuid_1',
                status: 'CONFIRMED',
                concept: {
                    uuid: 'concept_uuid_1',
                    name: 'Condition Name 1'
                }
            }
        ],
        newlyAddedDiagnoses: [
            {
                uuid: 'diagnosis_uuid_1',
                certainty: 'CONFIRMED',
                codedAnswer: {
                    uuid: 'coded_answer_uuid_1',
                    name: 'Diagnosis Name 1'
                }
            },
            {
                uuid: 'diagnosis_uuid_2',
                certainty: 'CONFIRMED',
                codedAnswer: {
                    uuid: 'coded_answer_uuid_2',
                    name: 'Diagnosis Name 2'
                }
            }
        ],
        draftDrug: [
            {
                uuid: 'medication_uuid_1',
                drug: {
                    uuid: 'drug_uuid_1',
                    name: 'Drug Name 1'
                },
                instructions: 'Take once a day',
                effectiveStartDate: '2023-10-03T08:00:00Z',
                durationInDays: 7,
                durationUnit: 'DAYS',
                asNeeded: false,
                uniformDosingType: {
                    frequency: 'Once daily',
                    dose: 1
                },
                doseUnits: 'mg'
            }
        ]
    };

    var mockBundle = {
        "entry": [
            {
                "resource": {
                    "resourceType": "MedicationRequest",
                    "medicationCodeableConcept": {
                        "coding": [
                            {
                                "system": "dummySystem",
                                "code": "987654321",
                                "display": "Atorvastatin 10 mg oral tablet"
                            }
                        ],
                    }
                }
            },
            {
                "resource": {
                    "resourceType": "Condition",
                    "code": {
                        "coding": [{"system": "dummySystem", "code": "123456789", "display": "Asthma"}],
                        "text": "Asthma"
                    },
                    "subject": {"reference": "Patient/c3182a92-c3a9-415a-900d-178146c87062"}
                }
            }
        ]
    };

    var cdssService, messagingService;
    var sentBundles = [];
    var treatmentService = jasmine.createSpyObj('treatmentService', ['getActiveDrugOrders']);
    treatmentService.getActiveDrugOrders.and.returnValue(Promise.resolve([]));
    var drugService = jasmine.createSpyObj('drugService', ['getDrugConceptSourceMapping', 'sendDiagnosisDrugBundle', 'getDrugById']);
    drugService.getDrugById.and.returnValue(Promise.resolve({}));
    drugService.sendDiagnosisDrugBundle.and.callFake(function (bundle) {
        sentBundles.push(bundle);
        return specUtil.respondWith({ data: [] });
    });
    drugService.getDrugConceptSourceMapping.and.callFake(function (drugUuid) {
        var system = 'http://example.com';
        if (drugUuid === 'drug_source_one_uuid') {
            system = 'http://source-one.example.org';
        } else if (drugUuid === 'drug_source_two_uuid') {
            system = 'http://source-two.example.org';
        }
        return specUtil.respondWith({
            data: {
                entry: [{
                    resource: {
                        code: {
                            coding: [{
                                system: 'http://example.com',
                                code: '12345',
                                display: 'Sample Drug'
                            }]
                        }
                    }
                }]
            }
        });
    });

    beforeEach(function () {
        module('bahmni.clinical');

        module(function ($provide) {
            $provide.value('drugService', drugService);
        });

        inject(['cdssService', '$rootScope', 'messagingService', function (cdssServiceInjected, $rootScopeInjected, messagingServiceInjected) {
            cdssService = cdssServiceInjected;
            rootScope = $rootScopeInjected;
            messagingService = messagingServiceInjected;
            spyOn(messagingService, 'showMessage');
        }]);
    });

    it('Should feturn an object with parameters for cdss request', function () {
        var params = cdssService.createParams(consultationDataMock);
        expect(params.patient).toEqual(consultationDataMock.patient);
        expect(params.conditions).toEqual(consultationDataMock.conditions);
        expect(params.diagnosis).toEqual(consultationDataMock.newlyAddedDiagnoses);
        expect(params.medications).toEqual(consultationDataMock.draftDrug);
    });

    it('Should return a bundle of resources', function () {
        cdssService.createFhirBundle(consultationDataMock.patient, consultationDataMock.conditions, consultationDataMock.draftDrug, consultationDataMock.newlyAddedDiagnoses, 'http://example.com').then(function (bundle) {

            expect(bundle.resourceType).toEqual('Bundle');
            expect(bundle.type).toEqual('collection');
            expect(bundle.entry.length).toEqual(3);
            expect(bundle.entry[0].resource.resourceType).toEqual('Condition');
            expect(bundle.entry[2].resource.resourceType).toEqual('MedicationRequest');
        });
    });

    it('Should return an array of alerts sorted by status', function () {
        var alerts = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: false,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                }
            },
            {
                uuid: 'alert_uuid_2',
                indicator: 'critical',
                isActive: true,
                detail: 'Alert Detail 2',
                source: {
                    url: 'http://example.com'
                }
            },
            {
                uuid: 'alert_uuid_3',
                indicator: 'info',
                isActive: true,
                detail: 'Alert Detail 3',
                source: {
                    url: 'http://example.com'
                }
            }
        ];
        var sortedAlerts = cdssService.sortInteractionsByStatus(alerts);
        expect(sortedAlerts[0].indicator).toEqual('critical');
        expect(sortedAlerts[1].indicator).toEqual('warning');
        expect(sortedAlerts[2].indicator).toEqual('info');
    });

    it('Should return alerts with active status when new alerts present in bundle', function () {
        var newAlerts = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: false,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                },
                "referenceMedications": [
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            }
                        ]
                    },
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            }
                        ]
                    }
                ],
                "referenceConditions": [{
                    "coding": [
                        {
                            "system": "https://example.com",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        },
                        {
                            "system": "http://snomed.info/sct",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        }
                    ]
                },
                    {
                        "coding": [
                            {
                                "system": "https://example.com",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            },
                            {
                                "system": "http://snomed.info/sct",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            }
                        ]
                    }]
            }
        ];
        var currentAlert = [
        ];
        var updatedAlerts = cdssService.addNewAlerts(newAlerts, currentAlert, mockBundle);
        expect(updatedAlerts.length).toEqual(1);
        expect(updatedAlerts[0].isActive).toEqual(true);
    });
    it('Should return alerts with inactive status when alerts are already dismissed for the resources present in bundle', function () {
        var newAlerts = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: false,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                },
                "referenceMedications": [
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            }
                        ]
                    },
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            }
                        ]
                    }
                ],
                "referenceConditions": [{
                    "coding": [
                        {
                            "system": "https://example.com",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        },
                        {
                            "system": "http://snomed.info/sct",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        }
                    ]
                },
                    {
                        "coding": [
                            {
                                "system": "https://example.com",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            },
                            {
                                "system": "http://snomed.info/sct",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            }
                        ]
                    }]
            }
        ];
        var currentAlert = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: false,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                },
                "referenceMedications": [
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            }
                        ]
                    },
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            }
                        ]
                    }
                ],
                "referenceConditions": [{
                    "coding": [
                        {
                            "system": "https://example.com",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        },
                        {
                            "system": "http://snomed.info/sct",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        }
                    ]
                },
                    {
                        "coding": [
                            {
                                "system": "https://example.com",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            },
                            {
                                "system": "http://snomed.info/sct",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            }
                        ]
                    }]
            }
        ];
        var updatedAlerts = cdssService.addNewAlerts(newAlerts, currentAlert, mockBundle);
        expect(updatedAlerts.length).toEqual(1);
        expect(updatedAlerts[0].isActive).toEqual(false);
    });
    it('Should return alerts with active status when current alerts are  active for the resources present in bundle', function () {
        var newAlerts = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: false,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                },
                "referenceMedications": [
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            }
                        ]
                    },
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            }
                        ]
                    }
                ],
                "referenceConditions": [{
                    "coding": [
                        {
                            "system": "https://example.com",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        },
                        {
                            "system": "http://snomed.info/sct",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        }
                    ]
                },
                    {
                        "coding": [
                            {
                                "system": "https://example.com",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            },
                            {
                                "system": "http://snomed.info/sct",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            }
                        ]
                    }]
            }
        ];
        var currentAlert = [
            {
                uuid: 'alert_uuid_1',
                indicator: 'warning',
                isActive: true,
                detail: 'Alert Detail 1',
                source: {
                    url: 'http://example.com'
                },
                "referenceMedications": [
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654321",
                                "display": "Placeholder Medication1"
                            }
                        ]
                    },
                    {
                        "coding": [
                            {
                                "system": "http://snomed.info/sct",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            },
                            {
                                "system": "https://example.com",
                                "code": "987654320",
                                "display": "Placeholder Medication2"
                            }
                        ]
                    }
                ],
                "referenceConditions": [{
                    "coding": [
                        {
                            "system": "https://example.com",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        },
                        {
                            "system": "http://snomed.info/sct",
                            "code": "123456789",
                            "display": "Placeholder Condition1"
                        }
                    ]
                },
                    {
                        "coding": [
                            {
                                "system": "https://example.com",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            },
                            {
                                "system": "http://snomed.info/sct",
                                "code": "1234567890",
                                "display": "Placeholder Condition2"
                            }
                        ]
                    }]
            }
        ];
        var updatedAlerts = cdssService.addNewAlerts(newAlerts, currentAlert, mockBundle);
        expect(updatedAlerts.length).toEqual(1);
        expect(updatedAlerts[0].isActive).toEqual(true);
    });

    describe('getAlerts after save', function () {
        var savedOrder = {
            uuid: 'saved_order_uuid',
            drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'},
            drugNameDisplay: 'Drug Name 1',
            instructions: 'Take once a day',
            effectiveStartDate: '2023-10-03T08:00:00Z',
            durationInDays: 7,
            asNeeded: false,
            uniformDosingType: {frequency: 'Once daily', dose: 1},
            doseUnits: 'mg'
        };
        var existing = [{uuid: 'a1', isActive: true, detail: 'x', summary: 'x', indicator: 'critical'}];
        var consultationWithSavedOrder = function (orders) {
            return {
                conditions: [],
                newlyAddedDiagnoses: [],
                newlyAddedTabTreatments: {allMedicationTabConfig: {treatments: [], orderSetTreatments: []}},
                activeAndScheduledDrugOrders: orders
            };
        };

        beforeEach(function () {
            drugService.sendDiagnosisDrugBundle.calls.reset();
            treatmentService.getActiveDrugOrders.calls.reset();
            treatmentService.getActiveDrugOrders.and.returnValue(Promise.resolve([]));
            rootScope.cdssAlerts = existing;
        });

        it('should fetch active orders from the server when the consultation has none', function (done) {
            var contract = {uuid: 'srv_order', drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'}, dosingInstructions: {dose: 1, doseUnits: 'mg', frequency: 'Once a day'}};
            treatmentService.getActiveDrugOrders.and.returnValue(Promise.resolve([contract]));
            spyOn(Bahmni.Clinical.DrugOrderViewModel, 'createFromContract').and.returnValue(savedOrder);
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: [{uuid: 'a2', detail: 'y', summary: 'y'}]}));
            var consultation = consultationWithSavedOrder(undefined);
            delete consultation.activeAndScheduledDrugOrders;
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                expect(treatmentService.getActiveDrugOrders).toHaveBeenCalledWith('p1');
                var bundle = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0];
                expect(bundle.entry.some(function (e) { return e.resource.resourceType === 'MedicationRequest'; })).toBe(true);
                done();
            });
        });

        it('should add SNOMED reference maps to saved orders that lack them', function (done) {
            drugService.getDrugById.and.returnValue(Promise.resolve({drugReferenceMaps: [{conceptReferenceTerm: {code: '12345'}}]}));
            drugService.getDrugConceptSourceMapping.and.returnValue(Promise.resolve({data: {entry: [{resource: {code: {coding: [{system: 'http://snomed.info/sct'}]}}}]}}));
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            cdssService.getAlerts(true, consultationWithSavedOrder([savedOrder]), {uuid: 'p1'}).then(function () {
                expect(drugService.getDrugById).toHaveBeenCalledWith('drug_uuid_1');
                var bundle = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0];
                var request = bundle.entry.filter(function (e) { return e.resource.resourceType === 'MedicationRequest'; })[0].resource;
                expect(request.medicationCodeableConcept.coding[0]).toEqual({system: 'http://snomed.info/sct', code: '12345', display: 'Drug Name 1'});
                done();
            });
        });

        it('should warn when a newly added medication has no route', function (done) {
            var consultation = consultationWithSavedOrder([]);
            consultation.newlyAddedTabTreatments.allMedicationTabConfig.treatments = [{
                drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'},
                drugNameDisplay: 'Drug Name 1',
                route: '',
                effectiveStartDate: '2023-10-03T08:00:00Z',
                uniformDosingType: {frequency: 'Once daily', dose: 1},
                doseUnits: 'mg'
            }];
            var alertsPromise = cdssService.getAlerts(true, consultation, {uuid: 'p1'});
            expect(messagingService.showMessage).toHaveBeenCalledWith(
                'error',
                'CDSS_ROUTE_NOT_SELECTED'
            );
            alertsPromise.then(function () {
                done();
            });
        });

        it('should not warn when a newly added medication has a route', function (done) {
            var consultation = consultationWithSavedOrder([]);
            consultation.newlyAddedTabTreatments.allMedicationTabConfig.treatments = [{
                drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'},
                drugNameDisplay: 'Drug Name 1',
                route: 'Oral',
                effectiveStartDate: '2023-10-03T08:00:00Z',
                uniformDosingType: {frequency: 'Once daily', dose: 1},
                doseUnits: 'mg'
            }];
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                expect(messagingService.showMessage).not.toHaveBeenCalled();
                done();
            });
        });

        it('should send variable-dose orders to CDSS with dosage check skipped', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            var consultation = consultationWithSavedOrder([]);
            consultation.variableDoseTreatments = [{
                uuid: 'vdp_order',
                drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'},
                drugName: 'Drug Name 1',
                startDate: '2023-10-03T08:00:00Z',
                totalDays: 7,
                route: 'Oral',
                units: 'mg',
                stages: [{
                    stageName: 'Stage 1',
                    dose: '1',
                    unit: 'mg',
                    frequency: 'Once daily',
                    duration: 7,
                    durationUnit: 'Day(s)'
                }]
            }];
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                var bundle = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0];
                var request = bundle.entry.filter(function (e) { return e.resource.resourceType === 'MedicationRequest'; })[0].resource;
                expect(request.id).toBe('vdp_order');
                expect(request.extension[0]).toEqual({
                    url: 'https://bahmni.org/fhir/StructureDefinition/skip-dosage-check',
                    valueBoolean: true
                });
                done();
            });
        });

        it('should not fetch active orders when the consultation already has them', function (done) {
            treatmentService.getActiveDrugOrders.calls.reset();
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            cdssService.getAlerts(true, consultationWithSavedOrder([savedOrder]), {uuid: 'p1'}).then(function () {
                expect(treatmentService.getActiveDrugOrders).not.toHaveBeenCalled();
                done();
            });
        });

        it('should fetch active orders from the server when the consultation has an empty list', function (done) {
            var contract = {uuid: 'srv_order', drug: {uuid: 'drug_uuid_1', name: 'Drug Name 1'}, dosingInstructions: {dose: 1, doseUnits: 'mg', frequency: 'Once a day'}};
            treatmentService.getActiveDrugOrders.and.returnValue(Promise.resolve([contract]));
            spyOn(Bahmni.Clinical.DrugOrderViewModel, 'createFromContract').and.returnValue(savedOrder);
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            cdssService.getAlerts(true, consultationWithSavedOrder([]), {uuid: 'p1'}).then(function () {
                expect(treatmentService.getActiveDrugOrders).toHaveBeenCalledWith('p1');
                var bundle = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0];
                expect(bundle.entry.some(function (e) { return e.resource.resourceType === 'MedicationRequest'; })).toBe(true);
                done();
            });
        });

        it('should skip CDSS and keep existing alerts when fetching active orders fails', function (done) {
            treatmentService.getActiveDrugOrders.and.returnValue(Promise.reject(new Error('network')));
            var consultation = consultationWithSavedOrder(undefined);
            delete consultation.activeAndScheduledDrugOrders;
            consultation.newlyAddedDiagnoses = [{codedAnswer: {uuid: 'd1', name: 'Glaucoma', mappings: [{code: '23986001'}]}}];
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                expect(drugService.sendDiagnosisDrugBundle).not.toHaveBeenCalled();
                expect(rootScope.cdssAlerts).toBe(existing);
                done();
            });
        });

        it('should skip CDSS and keep existing alerts when fetching active orders fails after save', function (done) {
            treatmentService.getActiveDrugOrders.and.returnValue(Promise.reject(new Error('network')));
            var consultation = consultationWithSavedOrder(undefined);
            delete consultation.activeAndScheduledDrugOrders;
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}, true).then(function () {
                expect(drugService.sendDiagnosisDrugBundle).not.toHaveBeenCalled();
                expect(rootScope.cdssAlerts).toBe(existing);
                done();
            });
        });

        it('should still send the diagnosis when the fetch succeeds but the patient has no active orders', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            var consultation = consultationWithSavedOrder([]);
            consultation.newlyAddedDiagnoses = [{codedAnswer: {uuid: 'd1', name: 'Glaucoma', mappings: [{code: '23986001'}]}}];
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                expect(drugService.sendDiagnosisDrugBundle).toHaveBeenCalled();
                done();
            });
        });

        it('should send saved orders as MedicationRequest', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: [{uuid: 'a2', detail: 'y', summary: 'y'}]}));
            cdssService.getAlerts(true, consultationWithSavedOrder([savedOrder]), {uuid: 'p1'}, true).then(function () {
                var bundle = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0];
                expect(bundle.entry.length).toBe(1);
                expect(bundle.entry[0].resource.resourceType).toBe('MedicationRequest');
                expect(bundle.entry[0].resource.id).toBe('saved_order_uuid');
                done();
            });
        });

        it('should not call CDSS or clear alerts when nothing but the patient is available', function (done) {
            cdssService.getAlerts(true, consultationWithSavedOrder([]), {uuid: 'p1'}, true).then(function () {
                expect(drugService.sendDiagnosisDrugBundle).not.toHaveBeenCalled();
                expect(rootScope.cdssAlerts).toBe(existing);
                done();
            });
        });

        it('should keep existing alerts when post-save response is empty', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            cdssService.getAlerts(true, consultationWithSavedOrder([savedOrder]), {uuid: 'p1'}, true).then(function () {
                expect(rootScope.cdssAlerts).toBe(existing);
                done();
            });
        });

        it('should ignore discontinued and voided saved orders', function (done) {
            var orders = [angular.extend({}, savedOrder, {action: 'DISCONTINUE'}), angular.extend({}, savedOrder, {uuid: 'v', voided: true})];
            cdssService.getAlerts(true, consultationWithSavedOrder(orders), {uuid: 'p1'}, true).then(function () {
                expect(drugService.sendDiagnosisDrugBundle).not.toHaveBeenCalled();
                done();
            });
        });

        it('should include saved orders before save so a new diagnosis is checked against them', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            var consultation = consultationWithSavedOrder([savedOrder]);
            consultation.newlyAddedDiagnoses = [{codedAnswer: {uuid: 'd1', name: 'Glaucoma', mappings: [{code: '23986001'}]}}];
            cdssService.getAlerts(true, consultation, {uuid: 'p1'}).then(function () {
                var types = drugService.sendDiagnosisDrugBundle.calls.mostRecent().args[0].entry.map(function (e) {
                    return e.resource.resourceType;
                });
                expect(types).toContain('MedicationRequest');
                expect(types).toContain('Condition');
                done();
            });
        });

        it('should still replace alerts with an empty response before save', function (done) {
            drugService.sendDiagnosisDrugBundle.and.returnValue(Promise.resolve({data: []}));
            cdssService.getAlerts(true, consultationWithSavedOrder([savedOrder]), {uuid: 'p1'}).then(function () {
                expect(rootScope.cdssAlerts).toEqual([]);
                done();
            });
        });
    });

    describe('removeAlertsForDrug', function () {
        var drugAlert = {
            uuid: 'alert_1',
            referenceMedications: [{
                coding: [{code: 'drug_uuid_1', display: 'Drug Name 1'}]
            }]
        };
        var otherAlert = {
            uuid: 'alert_2',
            referenceMedications: [{
                coding: [{code: 'drug_uuid_2', display: 'Drug Name 2'}]
            }]
        };

        beforeEach(function () {
            rootScope.cdssAlerts = [drugAlert, otherAlert];
        });

        it('removes alerts that reference the drug by uuid', function () {
            var removed = cdssService.removeAlertsForDrug({uuid: 'drug_uuid_1', name: 'Some other name'});
            expect(removed).toEqual([drugAlert]);
            expect(rootScope.cdssAlerts).toEqual([otherAlert]);
        });

        it('removes alerts that reference the drug by display name', function () {
            var removed = cdssService.removeAlertsForDrug({name: 'Drug Name 1'});
            expect(removed).toEqual([drugAlert]);
            expect(rootScope.cdssAlerts).toEqual([otherAlert]);
        });

        it('restores removed alerts without duplicating existing ones', function () {
            var removed = cdssService.removeAlertsForDrug({uuid: 'drug_uuid_1'});
            cdssService.restoreAlerts(removed);
            cdssService.restoreAlerts(removed);
            expect(rootScope.cdssAlerts).toEqual([otherAlert, drugAlert]);
        });
    });
});

