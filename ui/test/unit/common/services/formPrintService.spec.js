'use strict';

describe('FormPrintService', function () {
    var formPrintService, scope, q, printer, diagnosisService, observationsService, encounterService, visitService, allergyService, httpBackend;

    beforeEach(function () {
        module('bahmni.common.util');
        module(function ($provide) {
            printer = jasmine.createSpyObj('printer', ['print']);
            diagnosisService = jasmine.createSpyObj('diagnosisService', ['getPatientDiagnosis']);
            observationsService = jasmine.createSpyObj('observationsService', ['fetch']);
            encounterService = jasmine.createSpyObj('encounterService', ['findByEncounterUuid']);
            visitService = jasmine.createSpyObj('visitService', ['getVisitSummary']);
            allergyService = jasmine.createSpyObj('allergyService', ['fetchAndProcessAllergies']);
            var mockAppDescriptor = jasmine.createSpyObj('appDescriptor', ['getConfigValue']);
            mockAppDescriptor.getConfigValue.and.returnValue(undefined);
            var mockAppService = jasmine.createSpyObj('appService', ['getAppDescriptor']);
            mockAppService.getAppDescriptor.and.returnValue(mockAppDescriptor);
            $provide.value('printer', printer);
            $provide.value('diagnosisService', diagnosisService);
            $provide.value('observationsService', observationsService);
            $provide.value('encounterService', encounterService);
            $provide.value('visitService', visitService);
            $provide.value('allergyService', allergyService);
            $provide.value('appService', mockAppService);
        });

        inject(['formPrintService', '$httpBackend', function (formPrintServiceInjected, $httpBackend) {
            formPrintService = formPrintServiceInjected;
            httpBackend = $httpBackend;
            httpBackend.whenGET(/\/openmrs\/ws\/rest\/v1\/patient\/.*\/identifier/).respond(200, { results: [] });
        }]);
    });

    beforeEach(inject(function ($rootScope, $q) {
        scope = $rootScope.$new();
        q = $q;
    }));

    var mockDiagnosisService = function (data) {
        diagnosisService.getPatientDiagnosis.and.callFake(function () {
            return q.when(data);
        });
    };

    var mockObservationsService = function (data) {
        observationsService.fetch.and.callFake(function () {
            return q.when(data);
        });
    };

    var mockEncounterService = function (data) {
        encounterService.findByEncounterUuid.and.callFake(function () {
            return q.when(data);
        });
    };

    var mockVisitService = function (data) {
        visitService.getVisitSummary.and.callFake(function () {
            return q.when(data);
        });
    };

    var mockAllergyService = function (allergiesText) {
        allergyService.fetchAndProcessAllergies.and.callFake(function () {
            return q.when(allergiesText || '');
        });
    };

    it('should handle print for the given print data', function () {
        var printData = {};
        printData.bahmniObservations = [{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "HEIGHT",
                "valueAsString": "180.0"
            },{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "WEIGHT",
                "valueAsString": "72.0"
            }];
        printData.title = "Form";
        printData.printConfig = { 
                                    templateUrl: 'common/views/formPrint.html',
                                    header: 'Form',
                                    title: 'Bahmni Hospital',
                                    observationsConcepts: ["WEIGHT"],
                                    printDiagnosis:{
                                        "order": "PRIMARY",
                                        "certainity": "CONFIRMED"
                                    },
                                }
        printData.patient = {
            uuid:'patientUuid',
            givenName: 'Patient',
            familyName: 'One',
            identifier: 'BAH0001'
        };
        var location = {uuid: 'locationUuid', name: 'Bahmni'};
        var encounterUuid = 'encounterUuid';
        var diagnosesResponse = { data: [{ order: 'PRIMARY', certainty: 'CONFIRMED', codedAnswer : { name: 'Diagnosis', mappings: [{code: 'M12.9'}]} }]};
        var obsResponse = { data: [{
            "encounterDateTime": 1700558615000,
            "encounterUuid": "encounterUuid",
            "conceptNameToDisplay": "WEIGHT",
            "valueAsString": "72.0"
        }]}
        var allergyResponse = '';
        var encounterResponse = { data: { encounterUuid: 'encounterUuid', visitUuid: 'visitUuid' }};
        var visitSummaryResponse = { data: {visitUuid: 'visitUuid', visitType: 'OPD'}}
        
        mockDiagnosisService(diagnosesResponse);
        mockObservationsService(obsResponse);
        mockEncounterService(encounterResponse);
        mockAllergyService(allergyResponse);
        mockVisitService(visitSummaryResponse);
       
        formPrintService.printForm(printData, encounterUuid, location);
        scope.$digest();
        scope.$apply();
        expect(diagnosisService.getPatientDiagnosis).toHaveBeenCalledWith('patientUuid');
        expect(observationsService.fetch).toHaveBeenCalledWith('patientUuid', ["WEIGHT"], "latest", null, null, null, null, null);
        expect(encounterService.findByEncounterUuid).toHaveBeenCalledWith('encounterUuid');
        expect(allergyService.fetchAndProcessAllergies).toHaveBeenCalledWith('patientUuid');
        expect(printData.allergies).toBe(allergyResponse);
    });

    it('should handle print for the given print data for non coded diagnosis', function () {
        var printData = {};
        printData.bahmniObservations = [{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "HEIGHT",
                "valueAsString": "180.0"
            },{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "WEIGHT",
                "valueAsString": "72.0"
            }];
        printData.title = "Form";
        printData.printConfig = { 
                                    templateUrl: 'common/views/formPrint.html',
                                    header: 'Form',
                                    title: 'Bahmni Hospital',
                                    observationsConcepts: ["WEIGHT"],
                                    printDiagnosis:{
                                        "order": "PRIMARY",
                                        "certainity": "CONFIRMED"
                                    },
                                }
        printData.patient = {
            uuid:'patientUuid',
            givenName: 'Patient',
            familyName: 'One',
            identifier: 'BAH0001'
        };
        var location = {uuid: 'locationUuid', name: 'Bahmni'};
        var encounterUuid = 'encounterUuid';
        var diagnosesResponse = { data: [{ order: 'PRIMARY', certainty: 'CONFIRMED', codedAnswer :  null, freeTextAnswer : 'Test' }]};
        var obsResponse = { data: [{
            "encounterDateTime": 1700558615000,
            "encounterUuid": "encounterUuid",
            "conceptNameToDisplay": "WEIGHT",
            "valueAsString": "72.0"
        }]}
        var allergyResponse = '';
        var encounterResponse = { data: { encounterUuid: 'encounterUuid', visitUuid: 'visitUuid' }};
        var visitSummaryResponse = { data: {visitUuid: 'visitUuid', visitType: 'OPD'}}

        mockDiagnosisService(diagnosesResponse);
        mockObservationsService(obsResponse);
        mockEncounterService(encounterResponse);
        mockAllergyService(allergyResponse);
        mockVisitService(visitSummaryResponse);

        formPrintService.printForm(printData, encounterUuid, location);
        scope.$digest();
        scope.$apply();
        expect(diagnosisService.getPatientDiagnosis).toHaveBeenCalledWith('patientUuid');
        expect(observationsService.fetch).toHaveBeenCalledWith('patientUuid', ["WEIGHT"], "latest", null, null, null, null, null);
        expect(encounterService.findByEncounterUuid).toHaveBeenCalledWith('encounterUuid');
        expect(allergyService.fetchAndProcessAllergies).toHaveBeenCalledWith('patientUuid');
        expect(printData.allergies).toBe(allergyResponse);
    });

    it('should handle print for the given print data for coded diagnosis without mappings', function () {
        var printData = {};
        printData.bahmniObservations = [{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "HEIGHT",
                "valueAsString": "180.0"
            },{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "WEIGHT",
                "valueAsString": "72.0"
            }];
        printData.title = "Form";
        printData.printConfig = { 
                                    templateUrl: 'common/views/formPrint.html',
                                    header: 'Form',
                                    title: 'Bahmni Hospital',
                                    observationsConcepts: ["WEIGHT"],
                                    printDiagnosis:{
                                        "order": "PRIMARY",
                                        "certainity": "CONFIRMED"
                                    },
                                }
        printData.patient = {
            uuid:'patientUuid',
            givenName: 'Patient',
            familyName: 'One',
            identifier: 'BAH0001'
        };
        var location = {uuid: 'locationUuid', name: 'Bahmni'};
        var encounterUuid = 'encounterUuid';
        var diagnosesResponse = { data: [{ order: 'PRIMARY', certainty: 'CONFIRMED', codedAnswer : { name: 'Diagnosis', mappings: []} }]};
        var obsResponse = { data: [{
            "encounterDateTime": 1700558615000,
            "encounterUuid": "encounterUuid",
            "conceptNameToDisplay": "WEIGHT",
            "valueAsString": "72.0"
        }]}
        var allergyResponse = '';
        var encounterResponse = { data: { encounterUuid: 'encounterUuid', visitUuid: 'visitUuid' }};
        var visitSummaryResponse = { data: {visitUuid: 'visitUuid', visitType: 'OPD'}}

        mockDiagnosisService(diagnosesResponse);
        mockObservationsService(obsResponse);
        mockEncounterService(encounterResponse);
        mockAllergyService(allergyResponse);
        mockVisitService(visitSummaryResponse);

        formPrintService.printForm(printData, encounterUuid, location);
        scope.$digest();
        scope.$apply();
        expect(diagnosisService.getPatientDiagnosis).toHaveBeenCalledWith('patientUuid');
        expect(observationsService.fetch).toHaveBeenCalledWith('patientUuid', ["WEIGHT"], "latest", null, null, null, null, null);
        expect(encounterService.findByEncounterUuid).toHaveBeenCalledWith('encounterUuid');
        expect(allergyService.fetchAndProcessAllergies).toHaveBeenCalledWith('patientUuid');
        expect(printData.allergies).toBe(allergyResponse);
    });

    it('should handle print for the given print data for multiple diagnosis', function () {
        var printData = {};
        printData.bahmniObservations = [{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "HEIGHT",
                "valueAsString": "180.0"
            },{
                "encounterDateTime": 1700558615000,
                "encounterUuid": "encounterUuid",
                "conceptNameToDisplay": "WEIGHT",
                "valueAsString": "72.0"
            }];
        printData.title = "Form";
        printData.printConfig = { 
                                    templateUrl: 'common/views/formPrint.html',
                                    header: 'Form',
                                    title: 'Bahmni Hospital',
                                    observationsConcepts: ["WEIGHT"],
                                    printDiagnosis:{
                                        "order": "PRIMARY",
                                        "certainity": "CONFIRMED"
                                    },
                                }
        printData.patient = {
            uuid:'patientUuid',
            givenName: 'Patient',
            familyName: 'One',
            identifier: 'BAH0001'
        };
        var location = {uuid: 'locationUuid', name: 'Bahmni'};
        var encounterUuid = 'encounterUuid';
        var diagnosesResponse = { data: [{ order: 'PRIMARY', certainty: 'CONFIRMED', codedAnswer : { name: 'Diagnosis', mappings: []} }, { order: 'PRIMARY', certainty: 'CONFIRMED', codedAnswer :  null, freeTextAnswer : 'Test' }]};
        var obsResponse = { data: [{
            "encounterDateTime": 1700558615000,
            "encounterUuid": "encounterUuid",
            "conceptNameToDisplay": "WEIGHT",
            "valueAsString": "72.0"
        }]}
        var allergyResponse = 'Pollen, Eggs';
        var encounterResponse = { data: { encounterUuid: 'encounterUuid', visitUuid: 'visitUuid' }};
        var visitSummaryResponse = { data: {visitUuid: 'visitUuid', visitType: 'OPD'}}

        mockDiagnosisService(diagnosesResponse);
        mockObservationsService(obsResponse);
        mockEncounterService(encounterResponse);
        mockAllergyService(allergyResponse);
        mockVisitService(visitSummaryResponse);

        formPrintService.printForm(printData, encounterUuid, location);
        scope.$digest();
        scope.$apply();
        expect(diagnosisService.getPatientDiagnosis).toHaveBeenCalledWith('patientUuid');
        expect(observationsService.fetch).toHaveBeenCalledWith('patientUuid', ["WEIGHT"], "latest", null, null, null, null, null);
        expect(encounterService.findByEncounterUuid).toHaveBeenCalledWith('encounterUuid');
        expect(allergyService.fetchAndProcessAllergies).toHaveBeenCalledWith('patientUuid');
        expect(printData.allergies).toBe(allergyResponse);
    });
});

describe('FormPrintService allergies with real allergyService', function () {
    var formPrintService, httpBackend, scope, noKnownAllergyUuid = 'no-known-allergy-uuid';

    var fhirAllergyBundle = { "entry":[
            { 
              "fullUrl": "http://gcp-dev-ug.emr.cure.org/openmrs/ws/fhir2/R4/AllergyIntolerance/a4161c4d-c470-4180-b8bf-ca2e9a51a371",
              "resource": {
                "resourceType": "AllergyIntolerance",
                "id": "a4161c4d-c470-4180-b8bf-ca2e9a51a371",
                "meta": {
                  "lastUpdated": "2024-03-26T17:54:31.000+05:30",
                  "tag": [
                    {
                      "system": "http://terminology.hl7.org/CodeSystem/v3-ObservationValue",
                      "code": "SUBSETTED",
                      "display": "Resource encoded in summary mode"
                    }
                  ]
                },
                "clinicalStatus": {
                  "coding": [
                    {
                      "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical",
                      "code": "active",
                      "display": "Active"
                    }
                  ],
                  "text": "Active"
                },
                "verificationStatus": {
                  "coding": [
                    {
                      "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
                      "code": "confirmed",
                      "display": "Confirmed"
                    }
                  ],
                  "text": "Confirmed"
                },
                "type": "allergy",
                "category": [
                  "food"
                ],
                "criticality": "unable-to-assess",
                "code": {
                  "coding": [
                    {
                      "code": "98696a68-5d73-48a4-b860-7f870168359f",
                      "display": "Chocolate"
                    }
                  ]
                },
                "patient": {
                  "reference": "Patient/86df1201-a806-4d26-a03b-e7a9bcc94e4a",
                  "type": "Patient",
                  "display": "Riya Test (Patient Identifier: UG240269)"
                },
                "recordedDate": "2024-03-26T17:54:31+05:30",
                "recorder": {
                  "reference": "Practitioner/c1c21e11-3f10-11e4-adec-0800271c1b75",
                  "type": "Practitioner",
                  "display": "superman Man"
                },
                "reaction": [
                  {
                    "substance": {
                      "coding": [
                        {
                          "code": "98696a68-5d73-48a4-b860-7f870168359f",
                          "display": "Chocolate"
                        }
                      ]
                    },
                    "manifestation": [
                      {
                        "coding": [
                          {
                            "code": "1171f21f-1810-496f-b8db-ea8dc9d05940",
                            "display": "Mental status change"
                          }
                        ]
                      }
                    ],
                    "severity": "moderate"
                  }
                ]
              }
            }
          ]};

    var buildPrintData = function () {
        return {
            printConfig: { templateUrl: 'common/views/formPrint.html', header: 'Form' },
            patient: { uuid: 'patientUuid', givenName: 'Patient', familyName: 'One', identifier: 'BAH0001' }
        };
    };

    var nkaEntry = function () {
        return { resource: { code: { coding: [{ code: noKnownAllergyUuid, display: 'No Known Allergy' }] } } };
    };

    beforeEach(function () {
        module('bahmni.common.util');
        module(function ($provide) {
            var mockAppDescriptor = jasmine.createSpyObj('appDescriptor', ['getConfigValue', 'formatUrl']);
            mockAppDescriptor.getConfigValue.and.returnValue(undefined);
            mockAppDescriptor.formatUrl.and.callFake(function (url, params) {
                return url.replace('{{patientUuid}}', params.patientUuid);
            });
            var mockAppService = jasmine.createSpyObj('appService', ['getAppDescriptor']);
            mockAppService.getAppDescriptor.and.returnValue(mockAppDescriptor);
            $provide.value('appService', mockAppService);
            $provide.value('printer', jasmine.createSpyObj('printer', ['print']));
            $provide.value('diagnosisService', jasmine.createSpyObj('diagnosisService', ['getPatientDiagnosis']));
            $provide.value('observationsService', jasmine.createSpyObj('observationsService', ['fetch']));
            $provide.value('encounterService', jasmine.createSpyObj('encounterService', ['findByEncounterUuid']));
            $provide.value('visitService', jasmine.createSpyObj('visitService', ['getVisitSummary']));
        });
        inject(['formPrintService', '$httpBackend', '$rootScope', function (service, $httpBackend, $rootScope) {
            formPrintService = service;
            httpBackend = $httpBackend;
            scope = $rootScope;
            httpBackend.whenGET(/\/openmrs\/ws\/rest\/v1\/patient\/.*\/identifier/).respond(200, { results: [] });
            httpBackend.whenGET(/globalproperty\?property=allergy\.concept\.noKnownAllergyUuid/).respond(200, noKnownAllergyUuid);
        }]);
    });

    it('should set the display names of the documented allergies on the print data', function () {
        var printData = buildPrintData();
        httpBackend.whenGET(/AllergyIntolerance\?patient=patientUuid/).respond(200, fhirAllergyBundle);

        formPrintService.printForm(printData, null, {});
        httpBackend.flush();
        scope.$digest();

        expect(printData.allergies).toBe('Chocolate');
    });

    it('should omit No Known Allergy when another allergy is documented', function () {
        var printData = buildPrintData();
        var bundle = angular.copy(fhirAllergyBundle);
        bundle.entry.push(nkaEntry());
        httpBackend.whenGET(/AllergyIntolerance\?patient=patientUuid/).respond(200, bundle);

        formPrintService.printForm(printData, null, {});
        httpBackend.flush();
        scope.$digest();

        expect(printData.allergies).toBe('Chocolate');
    });

    it('should keep No Known Allergy when it is the only entry', function () {
        var printData = buildPrintData();
        httpBackend.whenGET(/AllergyIntolerance\?patient=patientUuid/).respond(200, { entry: [nkaEntry()] });

        formPrintService.printForm(printData, null, {});
        httpBackend.flush();
        scope.$digest();

        expect(printData.allergies).toBe('No Known Allergy');
    });
});
