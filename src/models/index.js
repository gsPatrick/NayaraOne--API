'use strict';

const { Sequelize } = require('sequelize');
const sequelizeConfig = require('../config/database');

const sequelize = sequelizeConfig.sequelize;

const modelDefiners = {
  Group: require('./Group'),
  Company: require('./Company'),
  Unit: require('./Unit'),
  User: require('./User'),
  UserMembership: require('./UserMembership'),
  Session: require('./Session'),
  MfaCredential: require('./MfaCredential'),
  MfaStepUp: require('./MfaStepUp'),
  Role: require('./Role'),
  Permission: require('./Permission'),
  RolePermission: require('./RolePermission'),
  Substitution: require('./Substitution'),
  Task: require('./Task'),
  Notification: require('./Notification'),
  SystemSetting: require('./SystemSetting'),
  TenantSetting: require('./TenantSetting'),
  Rule: require('./Rule'),
  RuleVersion: require('./RuleVersion'),
  RuleScope: require('./RuleScope'),
  RuleDependency: require('./RuleDependency'),
  RuleException: require('./RuleException'),
  RuleApprovalRequest: require('./RuleApprovalRequest'),
  RuleApprovalStep: require('./RuleApprovalStep'),
  RulePublication: require('./RulePublication'),
  RuleSimulation: require('./RuleSimulation'),
  RuleTestCase: require('./RuleTestCase'),
  RuleEvaluationLog: require('./RuleEvaluationLog'),
  Person: require('./Person'),
  PersonRole: require('./PersonRole'),
  PersonContact: require('./PersonContact'),
  PersonDocument: require('./PersonDocument'),
  PersonAddress: require('./PersonAddress'),
  CommunicationConsent: require('./CommunicationConsent'),
  File: require('./File'),
  FileLink: require('./FileLink'),
  Property: require('./Property'),
  PropertyAddress: require('./PropertyAddress'),
  PropertyOwner: require('./PropertyOwner'),
  PropertyOffer: require('./PropertyOffer'),
  PropertyTax: require('./PropertyTax'),
  PropertyPriceHistory: require('./PropertyPriceHistory'),
  PropertyMedia: require('./PropertyMedia'),
  PropertyDocument: require('./PropertyDocument'),
  PropertyInternalOccurrence: require('./PropertyInternalOccurrence'),
  Condominium: require('./Condominium'),
  CondominiumTower: require('./CondominiumTower'),
  CondominiumCharacteristic: require('./CondominiumCharacteristic'),
  CondominiumPhoto: require('./CondominiumPhoto'),
  Opportunity: require('./Opportunity'),
  PropertyRadar: require('./PropertyRadar'),
  RadarMatch: require('./RadarMatch'),
  Cart: require('./Cart'),
  CartVersion: require('./CartVersion'),
  CartShareRouting: require('./CartShareRouting'),
  Proposal: require('./Proposal'),
  FeedbackCase: require('./FeedbackCase'),
  Visit: require('./Visit'),
  Message: require('./Message'),
  Contract: require('./Contract'),
  ContractParty: require('./ContractParty'),
  ContractVersion: require('./ContractVersion'),
  Signature: require('./Signature'),
  SignatureProviderRouting: require('./SignatureProviderRouting'),
  SignatureEnvelope: require('./SignatureEnvelope'),
  ContractClause: require('./ContractClause'),
  ContractTemplate: require('./ContractTemplate'),
  ContractTemplateClause: require('./ContractTemplateClause'),
  ContractNumberSequence: require('./ContractNumberSequence'),
  ContractAmendment: require('./ContractAmendment'),
  TemplateVersion: require('./TemplateVersion'),
  NayDraftSuggestion: require('./NayDraftSuggestion'),
  ClauseLibrary: require('./ClauseLibrary'),
  AddendumSignature: require('./AddendumSignature'),
  LegalCase: require('./LegalCase'),
  LegalCaseParty: require('./LegalCaseParty'),
  LegalDeadline: require('./LegalDeadline'),
  Inspection: require('./Inspection'),
  InspectionItem: require('./InspectionItem'),
  InspectionMedia: require('./InspectionMedia'),
  InspectionSignature: require('./InspectionSignature'),
  Guarantee: require('./Guarantee'),
  ContractTax: require('./ContractTax'),
  KeyDelivery: require('./KeyDelivery'),
  ContractRequirement: require('./ContractRequirement'),
  Notice: require('./Notice'),
  EvidencePackage: require('./EvidencePackage'),
  EvidencePackageAccessLog: require('./EvidencePackageAccessLog'),
  InsuranceCase: require('./InsuranceCase'),
  InsurancePolicy: require('./InsurancePolicy'),
  InsurancePolicyParty: require('./InsurancePolicyParty'),
  InsuranceCoverage: require('./InsuranceCoverage'),
  InsuranceInstallment: require('./InsuranceInstallment'),
  InsuranceClaim: require('./InsuranceClaim'),
  InsuranceClaimEvent: require('./InsuranceClaimEvent'),
  InsuranceRenewalTask: require('./InsuranceRenewalTask'),
  InsuranceProviderSubmission: require('./InsuranceProviderSubmission'),
  BankAccount: require('./BankAccount'),
  CostCenter: require('./CostCenter'),
  ResultCenter: require('./ResultCenter'),
  FinancialEntry: require('./FinancialEntry'),
  ChartOfAccount: require('./ChartOfAccount'),
  ChartOfAccountVersion: require('./ChartOfAccountVersion'),
  PaymentIntent: require('./PaymentIntent'),
  BankPaymentProviderRouting: require('./BankPaymentProviderRouting'),
  IntercompanyTransfer: require('./IntercompanyTransfer'),
  PeriodClosure: require('./PeriodClosure'),
  PeriodClosureSnapshot: require('./PeriodClosureSnapshot'),
  BankStatementImport: require('./BankStatementImport'),
  BankStatementEntry: require('./BankStatementEntry'),
  PortalListing: require('./PortalListing'),
  BankTransaction: require('./BankTransaction'),
  Reconciliation: require('./Reconciliation'),
  ApprovalRequest: require('./ApprovalRequest'),
  ApprovalStep: require('./ApprovalStep'),
  Commission: require('./Commission'),
  CommissionInstallment: require('./CommissionInstallment'),
  OwnerRepass: require('./OwnerRepass'),
  AnomalyCase: require('./AnomalyCase'),
  BudgetForecast: require('./BudgetForecast'),
  MarketingCampaign: require('./MarketingCampaign'),
  MarketingCampaignAudience: require('./MarketingCampaignAudience'),
  MarketingCampaignStep: require('./MarketingCampaignStep'),
  MarketingContentItem: require('./MarketingContentItem'),
  MarketingContentVersion: require('./MarketingContentVersion'),
  MarketingTemplate: require('./MarketingTemplate'),
  MarketingPublicationJob: require('./MarketingPublicationJob'),
  MarketingPublicationResult: require('./MarketingPublicationResult'),
  MarketingAutomationFlow: require('./MarketingAutomationFlow'),
  MarketingAutomationVersion: require('./MarketingAutomationVersion'),
  MarketingAutomationRun: require('./MarketingAutomationRun'),
  MarketingSuppression: require('./MarketingSuppression'),
  MarketingTrackingLink: require('./MarketingTrackingLink'),
  MarketingAttributionEvent: require('./MarketingAttributionEvent'),
  MarketingReviewRequest: require('./MarketingReviewRequest'),
  TaxDocument: require('./TaxDocument'),
  Project: require('./Project'),
  ProjectStage: require('./ProjectStage'),
  MaintenanceCase: require('./MaintenanceCase'),
  WarrantyAction: require('./WarrantyAction'),
  StageMeasurement: require('./StageMeasurement'),
  MeasurementItem: require('./MeasurementItem'),
  DailyReport: require('./DailyReport'),
  StageDependency: require('./StageDependency'),
  DailyWorker: require('./DailyWorker'),
  DailyMaterial: require('./DailyMaterial'),
  BudgetLine: require('./BudgetLine'),
  Budget: require('./Budget'),
  ChangeOrder: require('./ChangeOrder'),
  MarginRule: require('./MarginRule'),
  QualityChecklistItem: require('./QualityChecklistItem'),
  Nonconformity: require('./Nonconformity'),
  LossRecord: require('./LossRecord'),
  ApprovalThreshold: require('./ApprovalThreshold'),
  ProjectType: require('./ProjectType'),
  ChecklistTemplate: require('./ChecklistTemplate'),
  BudgetRevision: require('./BudgetRevision'),
  MaterialRequest: require('./MaterialRequest'),
  ProjectCodeSequence: require('./ProjectCodeSequence'),
  InventoryItem: require('./InventoryItem'),
  InventoryMovement: require('./InventoryMovement'),
  InventoryLocation: require('./InventoryLocation'),
  InventoryStockBalance: require('./InventoryStockBalance'),
  InventoryReceipt: require('./InventoryReceipt'),
  InventoryReceiptItem: require('./InventoryReceiptItem'),
  InventoryRequisition: require('./InventoryRequisition'),
  InventoryRequisitionItem: require('./InventoryRequisitionItem'),
  Asset: require('./Asset'),
  AssetMovement: require('./AssetMovement'),
  InventoryToolLoan: require('./InventoryToolLoan'),
  InventoryMaintenanceOrder: require('./InventoryMaintenanceOrder'),
  InventoryLossCase: require('./InventoryLossCase'),
  InventoryAdjustmentProposal: require('./InventoryAdjustmentProposal'),
  InventoryCount: require('./InventoryCount'),
  InventoryCountItem: require('./InventoryCountItem'),
  FinancingCase: require('./FinancingCase'),
  CaseApplicant: require('./CaseApplicant'),
  CaseRequirement: require('./CaseRequirement'),
  CaseDocument: require('./CaseDocument'),
  Simulation: require('./Simulation'),
  ProviderSubmission: require('./ProviderSubmission'),
  ProviderStatusHistory: require('./ProviderStatusHistory'),
  WebhookInbox: require('./WebhookInbox'),
  ExternalCaseRouting: require('./ExternalCaseRouting'),
  WebhookPending: require('./WebhookPending'),
  Appraisal: require('./Appraisal'),
  CommissionEntitlement: require('./CommissionEntitlement'),
  ProviderAccount: require('./ProviderAccount'),
  IntegrationError: require('./IntegrationError'),
  InvoiceRequest: require('./InvoiceRequest'),
  InvoiceEvent: require('./InvoiceEvent'),
  FiscalObligation: require('./FiscalObligation'),
  AccountingExportBatch: require('./AccountingExportBatch'),
  AccountingExportLine: require('./AccountingExportLine'),
  AccountingReturnImport: require('./AccountingReturnImport'),
  FinancingProposal: require('./FinancingProposal'),
  CommissionAdjustment: require('./CommissionAdjustment'),
  DimobBatch: require('./DimobBatch'),
  DimobRecord: require('./DimobRecord'),
  FiscalReconciliation: require('./FiscalReconciliation'),
  PurchaseRequest: require('./PurchaseRequest'),
  PurchaseRequestItem: require('./PurchaseRequestItem'),
  Quotation: require('./Quotation'),
  SupplierOffer: require('./SupplierOffer'),
  SupplierOfferItem: require('./SupplierOfferItem'),
  PurchaseOrder: require('./PurchaseOrder'),
  PurchaseOrderItem: require('./PurchaseOrderItem'),
  GoodsReceipt: require('./GoodsReceipt'),
  GoodsReceiptItem: require('./GoodsReceiptItem'),
  ReceiptDiscrepancy: require('./ReceiptDiscrepancy'),
  SupplierEvaluation: require('./SupplierEvaluation'),
  SupplierQualification: require('./SupplierQualification'),
  OutboxEvent: require('./OutboxEvent'),
  IntegrationInbox: require('./IntegrationInbox'),
  IntegrationProvider: require('./IntegrationProvider'),
  IntegrationConnection: require('./IntegrationConnection'),
  IntegrationProviderHealth: require('./IntegrationProviderHealth'),
  IntegrationSyncCursor: require('./IntegrationSyncCursor'),
  IntegrationWebhookInbox: require('./IntegrationWebhookInbox'),
  IntegrationDispatch: require('./IntegrationDispatch'),
  EmailMessage: require('./EmailMessage'),
  EmailMessageEvent: require('./EmailMessageEvent'),
  EmailInboundMessage: require('./EmailInboundMessage'),
  EmailInboundAttachment: require('./EmailInboundAttachment'),
  SitePage: require('./SitePage'),
  FileQuarantine: require('./FileQuarantine'),
  CrmChannel: require('./CrmChannel'),
  CrmConversation: require('./CrmConversation'),
  CrmConversationLink: require('./CrmConversationLink'),
  InsurancePolicyVersion: require('./InsurancePolicyVersion'),
  InsuranceManualTask: require('./InsuranceManualTask'),
  DomainEvent: require('./DomainEvent'),
  AiRun: require('./AiRun'),
  AiAgent: require('./AiAgent'),
  AiAgentTool: require('./AiAgentTool'),
  AiServiceIdentity: require('./AiServiceIdentity'),
  AiSource: require('./AiSource'),
  AiToolCall: require('./AiToolCall'),
  AiEvaluation: require('./AiEvaluation'),
  AiEvaluationItem: require('./AiEvaluationItem'),
  AiFeedback: require('./AiFeedback'),
  AiGoldenCandidate: require('./AiGoldenCandidate'),
  AiGoldenCase: require('./AiGoldenCase'),
  KnowledgeEntry: require('./KnowledgeEntry'),
  AiRecommendation: require('./AiRecommendation'),
  AiMemory: require('./AiMemory'),
  AiIngestion: require('./AiIngestion'),
  AiChunk: require('./AiChunk'),
  AuditLog: require('./AuditLog'),
  BillingSchedule: require('./BillingSchedule'),
  BillingScheduleItem: require('./BillingScheduleItem'),
  CollectionCase: require('./CollectionCase'),
  CollectionCadenceStep: require('./CollectionCadenceStep'),
  RentAdjustment: require('./RentAdjustment'),
  GuaranteedRentContract: require('./GuaranteedRentContract'),
  RentAdvance: require('./RentAdvance'),
  UtilityObligation: require('./UtilityObligation'),
  UtilityAccount: require('./UtilityAccount'),
  UtilityReimbursement: require('./UtilityReimbursement'),
  LeaseObligationCycle: require('./LeaseObligationCycle'), // Fechamento M5 (§12): ciclo de cada obrigação da locação
  OwnershipTransferTask: require('./OwnershipTransferTask'),
};

const db = { sequelize, Sequelize };

for (const [name, definer] of Object.entries(modelDefiners)) {
  db[name] = definer(sequelize);
}
require('./timestampAliases').defineTimestampAliases(sequelize);

/**
 * Associações inferidas a partir das FKs documentadas (ver src/documentacao/models/*.md
 * para a lista de inferências de modelagem que não estavam explícitas nas fontes).
 * constraints:false porque as constraints físicas de FK já são criadas nas migrations
 * (podendo referenciar colunas de outros schemas Postgres); aqui definimos apenas a
 * associação lógica do Sequelize para uso em include/eager-loading.
 */
  db.Company.belongsTo(db.Group, { foreignKey: 'group_id', as: 'group', constraints: false });
  db.Unit.belongsTo(db.Company, { foreignKey: 'company_id', as: 'company', constraints: false });
  db.Unit.belongsTo(db.Group, { foreignKey: 'group_id', as: 'group', constraints: false });
  db.Session.belongsTo(db.User, { foreignKey: 'user_id', as: 'user', constraints: false });
  db.UserMembership.belongsTo(db.Company, { foreignKey: 'company_id', as: 'company', constraints: false });
  db.UserMembership.belongsTo(db.Group, { foreignKey: 'group_id', as: 'group', constraints: false });
  db.UserMembership.belongsTo(db.Role, { foreignKey: 'role_id', as: 'role', constraints: false });
  db.Role.belongsTo(db.Company, { foreignKey: 'company_id', as: 'company', constraints: false });
  db.Role.belongsTo(db.Group, { foreignKey: 'group_id', as: 'group', constraints: false });
  db.UserMembership.belongsTo(db.User, { foreignKey: 'user_id', as: 'user', constraints: false });
  db.UserMembership.belongsTo(db.Unit, { foreignKey: 'unit_id', as: 'unit', constraints: false });
  db.RolePermission.belongsTo(db.Role, { foreignKey: 'role_id', as: 'role', constraints: false });
  db.RolePermission.belongsTo(db.Permission, { foreignKey: 'permission_id', as: 'permission', constraints: false });
  db.Role.hasMany(db.RolePermission, { foreignKey: 'role_id', as: 'rolePermissions', constraints: false });
  db.Role.hasMany(db.UserMembership, { foreignKey: 'role_id', as: 'memberships', constraints: false });
  db.Substitution.belongsTo(db.User, { foreignKey: 'substitute_user_id', as: 'substituteUser', constraints: false });
  db.Substitution.belongsTo(db.User, { foreignKey: 'original_user_id', as: 'originalUser', constraints: false });
  db.Task.belongsTo(db.User, { foreignKey: 'assigned_to_user_id', as: 'assignedToUser', constraints: false });
  db.Notification.belongsTo(db.User, { foreignKey: 'user_id', as: 'user', constraints: false });
  db.RuleVersion.belongsTo(db.Rule, { foreignKey: 'rule_id', as: 'rule', constraints: false });
  db.RuleVersion.belongsTo(db.User, { foreignKey: 'published_by_user_id', as: 'publishedByUser', constraints: false });
  db.RuleScope.belongsTo(db.RuleVersion, { foreignKey: 'rule_version_id', as: 'ruleVersion', constraints: false });
  db.RuleDependency.belongsTo(db.Rule, { foreignKey: 'rule_id', as: 'rule', constraints: false });
  db.RuleDependency.belongsTo(db.Rule, { foreignKey: 'depends_on_rule_id', as: 'dependsOnRule', constraints: false });
  db.RuleException.belongsTo(db.Rule, { foreignKey: 'rule_id', as: 'rule', constraints: false });
  db.RuleException.belongsTo(db.User, { foreignKey: 'approved_by_user_id', as: 'approvedByUser', constraints: false });
  db.RuleApprovalRequest.belongsTo(db.RuleVersion, { foreignKey: 'rule_version_id', as: 'ruleVersion', constraints: false });
  db.RuleApprovalRequest.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.RuleApprovalStep.belongsTo(db.RuleApprovalRequest, { foreignKey: 'rule_approval_request_id', as: 'ruleApprovalRequest', constraints: false });
  db.RuleApprovalStep.belongsTo(db.User, { foreignKey: 'approver_user_id', as: 'approverUser', constraints: false });
  db.RulePublication.belongsTo(db.RuleVersion, { foreignKey: 'rule_version_id', as: 'ruleVersion', constraints: false });
  db.RulePublication.belongsTo(db.User, { foreignKey: 'published_by_user_id', as: 'publishedByUser', constraints: false });
  db.RuleSimulation.belongsTo(db.RuleVersion, { foreignKey: 'rule_version_id', as: 'ruleVersion', constraints: false });
  db.RuleSimulation.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.RuleTestCase.belongsTo(db.Rule, { foreignKey: 'rule_id', as: 'rule', constraints: false });
  db.RuleEvaluationLog.belongsTo(db.RuleVersion, { foreignKey: 'rule_version_id', as: 'ruleVersion', constraints: false });
  db.PersonRole.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.PersonContact.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.PersonDocument.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Person.hasMany(db.PersonRole, { foreignKey: 'person_id', as: 'roles', constraints: false });
  db.Person.hasMany(db.PersonContact, { foreignKey: 'person_id', as: 'contacts', constraints: false });
  db.Person.hasMany(db.PersonDocument, { foreignKey: 'person_id', as: 'documents', constraints: false });
  db.PersonAddress.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Person.hasMany(db.PersonAddress, { foreignKey: 'person_id', as: 'addresses', constraints: false });
  db.CommunicationConsent.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Person.hasMany(db.CommunicationConsent, { foreignKey: 'person_id', as: 'communicationConsents', constraints: false });
  db.Person.belongsTo(db.Person, { foreignKey: 'merged_into_id', as: 'mergedInto', constraints: false });

  // Marco 8 — Correspondente Bancário (financing_cases/case_applicants).
  db.FinancingCase.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.FinancingCase.hasMany(db.CaseApplicant, { foreignKey: 'financing_case_id', as: 'applicants', constraints: false });
  db.CaseApplicant.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });
  db.CaseApplicant.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  // Marco 8 Fase 2 — requirements/documents.
  db.FinancingCase.hasMany(db.CaseRequirement, { foreignKey: 'financing_case_id', as: 'requirements', constraints: false });
  db.CaseRequirement.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });
  db.CaseRequirement.hasMany(db.CaseDocument, { foreignKey: 'requirement_id', as: 'documents', constraints: false });
  db.CaseDocument.belongsTo(db.CaseRequirement, { foreignKey: 'requirement_id', as: 'requirement', constraints: false });
  db.CaseDocument.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });
  db.CaseDocument.belongsTo(db.File, { foreignKey: 'file_id', as: 'file', constraints: false });

  db.FinancingCase.hasMany(db.Simulation, { foreignKey: 'financing_case_id', as: 'simulations', constraints: false });
  db.Simulation.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });

  db.FinancingCase.hasMany(db.ProviderSubmission, { foreignKey: 'financing_case_id', as: 'submissions', constraints: false });
  db.ProviderSubmission.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });

  db.FinancingCase.hasMany(db.Appraisal, { foreignKey: 'financing_case_id', as: 'appraisals', constraints: false });
  db.Appraisal.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });

  db.FinancingCase.hasMany(db.CommissionEntitlement, { foreignKey: 'financing_case_id', as: 'commissionEntitlements', constraints: false });
  db.CommissionEntitlement.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });
  db.CommissionEntitlement.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });

  db.InvoiceRequest.hasMany(db.InvoiceEvent, { foreignKey: 'invoice_request_id', as: 'events', constraints: false });
  db.InvoiceEvent.belongsTo(db.InvoiceRequest, { foreignKey: 'invoice_request_id', as: 'invoiceRequest', constraints: false });
  db.InvoiceRequest.hasOne(db.TaxDocument, { foreignKey: 'invoice_request_id', as: 'taxDocument', constraints: false });
  db.TaxDocument.belongsTo(db.InvoiceRequest, { foreignKey: 'invoice_request_id', as: 'invoiceRequest', constraints: false });

  db.AccountingExportBatch.hasMany(db.AccountingExportLine, { foreignKey: 'batch_id', as: 'lines', constraints: false });
  db.AccountingExportLine.belongsTo(db.AccountingExportBatch, { foreignKey: 'batch_id', as: 'batch', constraints: false });
  db.AccountingExportLine.belongsTo(db.AccountingExportLine, { foreignKey: 'adjustment_of_line_id', as: 'adjustmentOfLine', constraints: false });

  db.DimobBatch.hasMany(db.DimobRecord, { foreignKey: 'dimob_batch_id', as: 'records', constraints: false });
  db.DimobRecord.belongsTo(db.DimobBatch, { foreignKey: 'dimob_batch_id', as: 'batch', constraints: false });

  db.FinancingCase.hasMany(db.ProviderStatusHistory, { foreignKey: 'financing_case_id', as: 'statusHistory', constraints: false });
  db.ProviderStatusHistory.belongsTo(db.FinancingCase, { foreignKey: 'financing_case_id', as: 'financingCase', constraints: false });
  db.Person.hasMany(db.Person, { foreignKey: 'merged_into_id', as: 'mergedFrom', constraints: false });
  db.File.belongsTo(db.User, { foreignKey: 'uploaded_by_user_id', as: 'uploadedByUser', constraints: false });
  db.FileLink.belongsTo(db.File, { foreignKey: 'file_id', as: 'file', constraints: false });
  db.Property.belongsTo(db.PropertyAddress, { foreignKey: 'address_id', as: 'address', constraints: false });
  db.PropertyOwner.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.PropertyOwner.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.PropertyOffer.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.PropertyTax.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Property.hasOne(db.PropertyTax, { foreignKey: 'property_id', as: 'tax', constraints: false });
  db.PropertyPriceHistory.belongsTo(db.PropertyOffer, { foreignKey: 'offer_id', as: 'offer', constraints: false });
  db.PropertyPriceHistory.belongsTo(db.User, { foreignKey: 'changed_by', as: 'changedByUser', constraints: false });
  db.PropertyMedia.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.PropertyDocument.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.PropertyInternalOccurrence.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Opportunity.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Opportunity.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Opportunity.belongsTo(db.User, { foreignKey: 'owner_user_id', as: 'ownerUser', constraints: false });
  db.PropertyRadar.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.PropertyRadar.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.Visit.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Visit.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.Visit.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Visit.belongsTo(db.User, { foreignKey: 'agent_user_id', as: 'agentUser', constraints: false });
  db.Message.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.Message.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.Message.belongsTo(db.User, { foreignKey: 'author_user_id', as: 'authorUser', constraints: false });
  db.Property.hasMany(db.PropertyOwner, { foreignKey: 'property_id', as: 'owners', constraints: false });
  db.Property.hasMany(db.PropertyOffer, { foreignKey: 'property_id', as: 'offers', constraints: false });
  db.Property.hasMany(db.PropertyMedia, { foreignKey: 'property_id', as: 'media', constraints: false });
  db.Property.hasMany(db.PropertyDocument, { foreignKey: 'property_id', as: 'documents', constraints: false });
  db.Property.hasMany(db.PropertyInternalOccurrence, { foreignKey: 'property_id', as: 'internalOccurrences', constraints: false });
  db.PropertyOffer.hasMany(db.PropertyPriceHistory, { foreignKey: 'offer_id', as: 'priceHistory', constraints: false });
  // --- Condomínio (Marco 10) ---
  db.Property.belongsTo(db.Condominium, { foreignKey: 'condominium_id', as: 'condominium', constraints: false });
  db.Condominium.hasMany(db.Property, { foreignKey: 'condominium_id', as: 'properties', constraints: false });
  db.CondominiumTower.belongsTo(db.Condominium, { foreignKey: 'condominium_id', as: 'condominium', constraints: false });
  db.CondominiumCharacteristic.belongsTo(db.Condominium, { foreignKey: 'condominium_id', as: 'condominium', constraints: false });
  db.CondominiumPhoto.belongsTo(db.Condominium, { foreignKey: 'condominium_id', as: 'condominium', constraints: false });
  db.Condominium.hasMany(db.CondominiumTower, { foreignKey: 'condominium_id', as: 'towers', constraints: false });
  db.Condominium.hasMany(db.CondominiumCharacteristic, { foreignKey: 'condominium_id', as: 'characteristics', constraints: false });
  db.Condominium.hasMany(db.CondominiumPhoto, { foreignKey: 'condominium_id', as: 'photos', constraints: false });
  db.Opportunity.hasMany(db.Visit, { foreignKey: 'opportunity_id', as: 'visits', constraints: false });
  db.Opportunity.hasMany(db.Message, { foreignKey: 'opportunity_id', as: 'messages', constraints: false });
  db.Opportunity.hasMany(db.PropertyRadar, { foreignKey: 'opportunity_id', as: 'radars', constraints: false });
  // --- CRM Marco 3: Proposal (M3-13/M3-25) e FeedbackCase (M3-20) ---
  db.Proposal.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.Proposal.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Proposal.belongsTo(db.Person, { foreignKey: 'proposed_by_person_id', as: 'proposedByPerson', constraints: false });
  db.Proposal.belongsTo(db.User, { foreignKey: 'decided_by_user_id', as: 'decidedByUser', constraints: false });
  db.Opportunity.hasMany(db.Proposal, { foreignKey: 'opportunity_id', as: 'proposals', constraints: false });
  db.FeedbackCase.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.FeedbackCase.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.FeedbackCase.belongsTo(db.User, { foreignKey: 'assigned_to_user_id', as: 'assignedToUser', constraints: false });
  db.Contract.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Contract.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.ContractParty.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.ContractParty.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.ContractVersion.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.ContractVersion.belongsTo(db.File, { foreignKey: 'document_file_id', as: 'documentFile', constraints: false });
  db.ContractVersion.belongsTo(db.ContractTemplate, { foreignKey: 'template_id', as: 'template', constraints: false });
  db.Contract.hasMany(db.ContractVersion, { foreignKey: 'contract_id', as: 'versions', constraints: false });
  db.Signature.belongsTo(db.ContractVersion, { foreignKey: 'contract_version_id', as: 'contractVersion', constraints: false });
  db.Signature.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.ContractTemplateClause.belongsTo(db.ContractTemplate, { foreignKey: 'contract_template_id', as: 'template', constraints: false });
  db.ContractTemplateClause.belongsTo(db.ContractClause, { foreignKey: 'contract_clause_id', as: 'clause', constraints: false });
  db.ContractTemplate.hasMany(db.ContractTemplateClause, { foreignKey: 'contract_template_id', as: 'templateClauses', constraints: false });
  db.ContractAmendment.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.ContractAmendment.belongsTo(db.File, { foreignKey: 'document_file_id', as: 'documentFile', constraints: false });
  db.Contract.hasMany(db.ContractAmendment, { foreignKey: 'contract_id', as: 'amendments', constraints: false });
  db.LegalCaseParty.belongsTo(db.LegalCase, { foreignKey: 'legal_case_id', as: 'legalCase', constraints: false });
  db.LegalCaseParty.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.LegalCase.hasMany(db.LegalCaseParty, { foreignKey: 'legal_case_id', as: 'parties', constraints: false });
  db.LegalCase.belongsTo(db.User, { foreignKey: 'escalation_user_id', as: 'escalationUser', constraints: false });
  db.EvidencePackageAccessLog.belongsTo(db.EvidencePackage, { foreignKey: 'evidence_package_id', as: 'evidencePackage', constraints: false });
  db.EvidencePackageAccessLog.belongsTo(db.User, { foreignKey: 'accessed_by_user_id', as: 'accessedByUser', constraints: false });
  db.LegalCase.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.LegalCase.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.LegalCase.belongsTo(db.User, { foreignKey: 'responsible_user_id', as: 'responsibleUser', constraints: false });
  db.LegalDeadline.belongsTo(db.LegalCase, { foreignKey: 'legal_case_id', as: 'legalCase', constraints: false });
  db.Inspection.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Inspection.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.Inspection.belongsTo(db.User, { foreignKey: 'inspector_user_id', as: 'inspectorUser', constraints: false });
  db.InspectionItem.belongsTo(db.Inspection, { foreignKey: 'inspection_id', as: 'inspection', constraints: false });
  db.Guarantee.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.ContractRequirement.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.Contract.hasMany(db.ContractRequirement, { foreignKey: 'contract_id', as: 'requirements', constraints: false });
  // AUD-016: associação faltante — necessária para evidencePackages.service.js montar a cadeia
  // de custódia incluindo o documento que satisfez cada item do checklist.
  db.ContractRequirement.belongsTo(db.File, { foreignKey: 'satisfied_by_file_id', as: 'satisfiedByFile', constraints: false });
  db.Notice.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.Notice.belongsTo(db.LegalCase, { foreignKey: 'legal_case_id', as: 'legalCase', constraints: false });
  db.Guarantee.belongsTo(db.Person, { foreignKey: 'guarantor_person_id', as: 'guarantorPerson', constraints: false });
  db.KeyDelivery.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.KeyDelivery.belongsTo(db.Inspection, { foreignKey: 'inspection_id', as: 'inspection', constraints: false });
  db.KeyDelivery.belongsTo(db.Person, { foreignKey: 'delivered_to_person_id', as: 'deliveredToPerson', constraints: false });
  db.KeyDelivery.belongsTo(db.User, { foreignKey: 'delivered_by_user_id', as: 'deliveredByUser', constraints: false });
  db.EvidencePackage.belongsTo(db.LegalCase, { foreignKey: 'legal_case_id', as: 'legalCase', constraints: false });
  db.InsuranceCase.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.InsuranceCase.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });

  // Insurance Hub (Marco 7 — procurement.insurance_*)
  db.InsurancePolicy.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.InsurancePolicy.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.InsurancePolicy.hasMany(db.InsurancePolicyParty, { foreignKey: 'policy_id', as: 'parties' });
  db.InsurancePolicyParty.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy' });
  db.InsurancePolicy.hasMany(db.InsuranceCoverage, { foreignKey: 'policy_id', as: 'coverages' });
  db.InsuranceCoverage.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy' });
  db.InsurancePolicy.hasMany(db.InsuranceInstallment, { foreignKey: 'policy_id', as: 'installments' });
  db.InsuranceInstallment.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy' });
  db.InsuranceInstallment.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.InsurancePolicy.hasMany(db.InsuranceClaim, { foreignKey: 'policy_id', as: 'claims' });
  db.InsuranceClaim.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy' });
  db.InsuranceClaim.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.InsuranceClaim.hasMany(db.InsuranceClaimEvent, { foreignKey: 'claim_id', as: 'events' });
  db.InsuranceClaimEvent.belongsTo(db.InsuranceClaim, { foreignKey: 'claim_id', as: 'claim' });
  db.InsurancePolicy.hasMany(db.InsuranceRenewalTask, { foreignKey: 'policy_id', as: 'renewalTasks' });
  db.InsuranceRenewalTask.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy' });
  db.InsuranceProviderSubmission.belongsTo(db.InsurancePolicy, { foreignKey: 'policy_id', as: 'policy', constraints: false });
  db.InsuranceProviderSubmission.belongsTo(db.InsuranceClaim, { foreignKey: 'claim_id', as: 'claim', constraints: false });
  db.BankAccount.belongsTo(db.Person, { foreignKey: 'owner_person_id', as: 'ownerPerson', constraints: false });
  db.FinancialEntry.belongsTo(db.BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount', constraints: false });
  db.FinancialEntry.belongsTo(db.CostCenter, { foreignKey: 'cost_center_id', as: 'costCenter', constraints: false });
  db.FinancialEntry.belongsTo(db.ResultCenter, { foreignKey: 'result_center_id', as: 'resultCenter', constraints: false });
  db.FinancialEntry.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.FinancialEntry.belongsTo(db.ChartOfAccount, { foreignKey: 'chart_of_account_id', as: 'chartOfAccount', constraints: false });
  db.ChartOfAccount.belongsTo(db.ChartOfAccount, { foreignKey: 'parent_account_id', as: 'parentAccount', constraints: false });
  db.ChartOfAccount.hasMany(db.ChartOfAccount, { foreignKey: 'parent_account_id', as: 'childAccounts', constraints: false });
  db.PaymentIntent.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.PaymentIntent.belongsTo(db.ApprovalRequest, { foreignKey: 'approval_request_id', as: 'approvalRequest', constraints: false });
  db.IntercompanyTransfer.belongsTo(db.Company, { foreignKey: 'from_company_id', as: 'fromCompany', constraints: false });
  db.IntercompanyTransfer.belongsTo(db.Company, { foreignKey: 'to_company_id', as: 'toCompany', constraints: false });
  db.IntercompanyTransfer.belongsTo(db.FinancialEntry, { foreignKey: 'from_entry_id', as: 'fromEntry', constraints: false });
  db.IntercompanyTransfer.belongsTo(db.FinancialEntry, { foreignKey: 'to_entry_id', as: 'toEntry', constraints: false });
  db.PeriodClosure.belongsTo(db.Company, { foreignKey: 'company_id', as: 'company', constraints: false });
  db.BankTransaction.belongsTo(db.BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount', constraints: false });
  db.Reconciliation.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.Reconciliation.belongsTo(db.BankTransaction, { foreignKey: 'bank_transaction_id', as: 'bankTransaction', constraints: false });
  db.Reconciliation.belongsTo(db.User, { foreignKey: 'matched_by_user_id', as: 'matchedByUser', constraints: false });
  db.ApprovalRequest.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.ApprovalStep.belongsTo(db.ApprovalRequest, { foreignKey: 'approval_request_id', as: 'approvalRequest', constraints: false });
  db.ApprovalStep.belongsTo(db.User, { foreignKey: 'approver_user_id', as: 'approverUser', constraints: false });
  db.Commission.belongsTo(db.Opportunity, { foreignKey: 'opportunity_id', as: 'opportunity', constraints: false });
  db.Commission.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.Commission.belongsTo(db.User, { foreignKey: 'beneficiary_user_id', as: 'beneficiaryUser', constraints: false });
  db.CommissionInstallment.belongsTo(db.Commission, { foreignKey: 'commission_id', as: 'commission', constraints: false });
  db.CommissionInstallment.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.OwnerRepass.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.OwnerRepass.belongsTo(db.Person, { foreignKey: 'owner_person_id', as: 'ownerPerson', constraints: false });
  db.OwnerRepass.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.OwnerRepass.belongsTo(db.BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount', constraints: false });
  db.TaxDocument.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.TaxDocument.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.TaxDocument.belongsTo(db.File, { foreignKey: 'file_id', as: 'file', constraints: false });
  db.Project.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.Project.belongsTo(db.User, { foreignKey: 'responsible_user_id', as: 'responsibleUser', constraints: false });
  db.ProjectStage.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.MaintenanceCase.belongsTo(db.Property, { foreignKey: 'property_id', as: 'property', constraints: false });
  db.MaintenanceCase.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.MaintenanceCase.belongsTo(db.Person, { foreignKey: 'opened_by_person_id', as: 'openedByPerson', constraints: false });
  db.MaintenanceCase.belongsTo(db.User, { foreignKey: 'responsible_user_id', as: 'responsibleUser', constraints: false });
  db.MaintenanceCase.hasMany(db.WarrantyAction, { foreignKey: 'warranty_case_id', as: 'warrantyActions', constraints: false });
  db.WarrantyAction.belongsTo(db.MaintenanceCase, { foreignKey: 'warranty_case_id', as: 'warrantyCase', constraints: false });
  db.WarrantyAction.belongsTo(db.User, { foreignKey: 'performed_by_user_id', as: 'performedByUser', constraints: false });
  db.Project.hasMany(db.ProjectStage, { foreignKey: 'project_id', as: 'stages', constraints: false });
  db.Project.hasMany(db.DailyReport, { foreignKey: 'project_id', as: 'dailyReports', constraints: false });
  db.Project.hasMany(db.BudgetLine, { foreignKey: 'project_id', as: 'budgetLines', constraints: false });
  db.Project.hasMany(db.QualityChecklistItem, { foreignKey: 'project_id', as: 'qualityItems', constraints: false });
  db.Project.belongsTo(db.Unit, { foreignKey: 'unit_id', as: 'unit', constraints: false });
  db.Project.hasMany(db.MaterialRequest, { foreignKey: 'project_id', as: 'materialRequests', constraints: false });
  db.MaterialRequest.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.MaterialRequest.belongsTo(db.ProjectStage, { foreignKey: 'stage_id', as: 'stage', constraints: false });
  db.MaterialRequest.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.Contract.belongsTo(db.Project, { foreignKey: 'construction_project_id', as: 'constructionProject', constraints: false });
  db.ProjectStage.hasMany(db.StageMeasurement, { foreignKey: 'project_stage_id', as: 'measurements', constraints: false });
  db.StageMeasurement.belongsTo(db.ProjectStage, { foreignKey: 'project_stage_id', as: 'stage', constraints: false });
  db.StageMeasurement.belongsTo(db.User, { foreignKey: 'measured_by_user_id', as: 'measuredByUser', constraints: false });
  db.StageMeasurement.belongsTo(db.User, { foreignKey: 'approved_by_user_id', as: 'approvedByUser', constraints: false });
  db.StageMeasurement.belongsTo(db.User, { foreignKey: 'reviewed_by_user_id', as: 'reviewedByUser', constraints: false });
  db.StageMeasurement.belongsTo(db.FinancialEntry, { foreignKey: 'payable_financial_entry_id', as: 'payableFinancialEntry', constraints: false });
  db.StageMeasurement.belongsTo(db.StageMeasurement, { foreignKey: 'parent_measurement_id', as: 'parentMeasurement', constraints: false });
  db.StageMeasurement.hasMany(db.MeasurementItem, { foreignKey: 'measurement_id', as: 'items', constraints: false });
  db.MeasurementItem.belongsTo(db.StageMeasurement, { foreignKey: 'measurement_id', as: 'measurement', constraints: false });
  db.FinancialEntry.belongsTo(db.Project, { foreignKey: 'construction_project_id', as: 'constructionProject', constraints: false });
  db.DailyReport.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.DailyReport.belongsTo(db.User, { foreignKey: 'reported_by_user_id', as: 'reportedByUser', constraints: false });
  db.DailyReport.belongsTo(db.DailyReport, { foreignKey: 'supersedes_id', as: 'supersedes', constraints: false });
  db.DailyReport.hasMany(db.DailyWorker, { foreignKey: 'daily_report_id', as: 'workers', constraints: false });
  db.DailyReport.hasMany(db.DailyMaterial, { foreignKey: 'daily_report_id', as: 'materials', constraints: false });
  db.DailyWorker.belongsTo(db.DailyReport, { foreignKey: 'daily_report_id', as: 'dailyReport', constraints: false });
  db.DailyWorker.belongsTo(db.Person, { foreignKey: 'person_id', as: 'person', constraints: false });
  db.DailyMaterial.belongsTo(db.DailyReport, { foreignKey: 'daily_report_id', as: 'dailyReport', constraints: false });
  db.ProjectStage.hasMany(db.StageDependency, { foreignKey: 'stage_id', as: 'dependencies', constraints: false });
  db.StageDependency.belongsTo(db.ProjectStage, { foreignKey: 'stage_id', as: 'stage', constraints: false });
  db.StageDependency.belongsTo(db.ProjectStage, { foreignKey: 'depends_on_stage_id', as: 'dependsOnStage', constraints: false });
  db.BudgetLine.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.BudgetLine.belongsTo(db.CostCenter, { foreignKey: 'cost_center_id', as: 'costCenter', constraints: false });
  db.BudgetLine.belongsTo(db.Budget, { foreignKey: 'budget_id', as: 'budget', constraints: false });
  db.Budget.hasMany(db.BudgetLine, { foreignKey: 'budget_id', as: 'lines', constraints: false });
  db.Budget.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.Budget.belongsTo(db.MarginRule, { foreignKey: 'rule_version_id', as: 'marginRule', constraints: false });
  db.Project.hasMany(db.Budget, { foreignKey: 'project_id', as: 'budgets', constraints: false });
  db.ChangeOrder.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.Project.hasMany(db.ChangeOrder, { foreignKey: 'project_id', as: 'changeOrders', constraints: false });
  db.QualityChecklistItem.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.QualityChecklistItem.belongsTo(db.ProjectStage, { foreignKey: 'project_stage_id', as: 'stage', constraints: false });
  db.QualityChecklistItem.belongsTo(db.User, { foreignKey: 'checked_by_user_id', as: 'checkedByUser', constraints: false });
  db.Project.hasMany(db.Nonconformity, { foreignKey: 'project_id', as: 'nonconformities', constraints: false });
  db.Nonconformity.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.Nonconformity.belongsTo(db.ProjectStage, { foreignKey: 'project_stage_id', as: 'stage', constraints: false });
  db.Nonconformity.belongsTo(db.User, { foreignKey: 'responsible_user_id', as: 'responsibleUser', constraints: false });
  db.Nonconformity.belongsTo(db.User, { foreignKey: 'accepted_by_user_id', as: 'acceptedByUser', constraints: false });
  db.Project.hasMany(db.LossRecord, { foreignKey: 'project_id', as: 'lossRecords', constraints: false });
  db.LossRecord.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.LossRecord.belongsTo(db.User, { foreignKey: 'approved_by_user_id', as: 'approvedByUser', constraints: false });
  db.LossRecord.belongsTo(db.LossRecord, { foreignKey: 'related_loss_record_id', as: 'relatedLossRecord', constraints: false });
  db.InventoryMovement.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryMovement.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.InventoryMovement.belongsTo(db.User, { foreignKey: 'moved_by_user_id', as: 'movedByUser', constraints: false });
  db.InventoryMovement.belongsTo(db.InventoryLocation, { foreignKey: 'source_location_id', as: 'sourceLocation', constraints: false });
  db.InventoryMovement.belongsTo(db.InventoryLocation, { foreignKey: 'destination_location_id', as: 'destinationLocation', constraints: false });
  // Achado real (auditoria Marco 7, rodada "check"): a coluna "Responsável" do histórico mostrava
  // sempre quem LANÇOU o movimento (movedByUser), nunca a pessoa escolhida como responsável pela
  // retirada (responsiblePersonId) — o dado já era salvo certo, só nunca era resolvido/exibido.
  db.InventoryMovement.belongsTo(db.Person, { foreignKey: 'responsible_person_id', as: 'responsiblePerson', constraints: false });
  db.InventoryLocation.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.InventoryMovement.belongsTo(db.ProjectStage, { foreignKey: 'stage_id', as: 'stage', constraints: false });
  db.InventoryAdjustmentProposal.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryAdjustmentProposal.belongsTo(db.InventoryLocation, { foreignKey: 'source_location_id', as: 'sourceLocation', constraints: false });
  db.InventoryAdjustmentProposal.belongsTo(db.InventoryLocation, { foreignKey: 'destination_location_id', as: 'destinationLocation', constraints: false });
  db.InventoryAdjustmentProposal.belongsTo(db.User, { foreignKey: 'proposed_by_user_id', as: 'proposedByUser', constraints: false });
  db.InventoryAdjustmentProposal.belongsTo(db.User, { foreignKey: 'decided_by_user_id', as: 'decidedByUser', constraints: false });
  db.InventoryStockBalance.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryStockBalance.belongsTo(db.InventoryLocation, { foreignKey: 'location_id', as: 'location', constraints: false });
  db.InventoryItem.hasMany(db.InventoryStockBalance, { foreignKey: 'inventory_item_id', as: 'stockBalances', constraints: false });
  db.InventoryReceipt.hasMany(db.InventoryReceiptItem, { foreignKey: 'receipt_id', as: 'items', constraints: false });
  db.InventoryReceiptItem.belongsTo(db.InventoryReceipt, { foreignKey: 'receipt_id', as: 'receipt', constraints: false });
  db.InventoryReceiptItem.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryReceipt.belongsTo(db.InventoryLocation, { foreignKey: 'destination_location_id', as: 'destinationLocation', constraints: false });
  // Achado real (auditoria Marco 7, rodada final): a lista de recebimentos não mostrava o
  // fornecedor — só o supplierPersonId cru existia. Associação só pra leitura.
  db.InventoryReceipt.belongsTo(db.Person, { foreignKey: 'supplier_person_id', as: 'supplier', constraints: false });
  db.InventoryRequisition.hasMany(db.InventoryRequisitionItem, { foreignKey: 'requisition_id', as: 'items', constraints: false });
  db.InventoryRequisitionItem.belongsTo(db.InventoryRequisition, { foreignKey: 'requisition_id', as: 'requisition', constraints: false });
  db.InventoryRequisitionItem.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryRequisition.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  // Nome do solicitante na lista de Requisições de material (auditoria Marco 7 "r2",
  // 2026-10-17): a tela só tinha o UUID requestedByUserId, nunca o nome — mesmo padrão de
  // movedByUser em InventoryMovement acima.
  db.InventoryRequisition.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.InventoryRequisition.belongsTo(db.ProjectStage, { foreignKey: 'stage_id', as: 'stage', constraints: false });
  db.Asset.belongsTo(db.User, { foreignKey: 'assigned_to_user_id', as: 'assignedToUser', constraints: false });
  db.Asset.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  db.Asset.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.Asset.belongsTo(db.InventoryLocation, { foreignKey: 'current_location_id', as: 'currentLocation', constraints: false });
  db.Asset.hasMany(db.AssetMovement, { foreignKey: 'asset_id', as: 'movements', constraints: false });
  db.AssetMovement.belongsTo(db.Asset, { foreignKey: 'asset_id', as: 'asset', constraints: false });
  db.InventoryToolLoan.belongsTo(db.Asset, { foreignKey: 'asset_id', as: 'asset', constraints: false });
  db.InventoryToolLoan.belongsTo(db.User, { foreignKey: 'person_user_id', as: 'person', constraints: false });
  db.InventoryMaintenanceOrder.belongsTo(db.Asset, { foreignKey: 'asset_id', as: 'asset', constraints: false });
  db.InventoryMaintenanceOrder.belongsTo(db.InventoryToolLoan, { foreignKey: 'source_tool_loan_id', as: 'sourceToolLoan', constraints: false });
  db.InventoryCount.hasMany(db.InventoryCountItem, { foreignKey: 'count_id', as: 'items', constraints: false });
  db.InventoryCountItem.belongsTo(db.InventoryCount, { foreignKey: 'count_id', as: 'count', constraints: false });
  db.InventoryCountItem.belongsTo(db.InventoryItem, { foreignKey: 'inventory_item_id', as: 'inventoryItem', constraints: false });
  db.InventoryCount.belongsTo(db.InventoryLocation, { foreignKey: 'location_id', as: 'location', constraints: false });
  db.PurchaseRequest.hasMany(db.PurchaseRequestItem, { foreignKey: 'purchase_request_id', as: 'items', constraints: false });
  // F8 (auditoria Marco 7): a lista de requisições de compra não mostrava a obra — só o
  // projectId cru existia, sem nome resolvido. Associação só pra leitura (constraints: false,
  // mesmo padrão já usado nas linhas acima pra não acoplar FK física onde não existe).
  db.PurchaseRequest.belongsTo(db.Project, { foreignKey: 'project_id', as: 'project', constraints: false });
  // Achado real (auditoria Marco 7, rodada final): o detalhe da requisição não mostrava quem
  // solicitou — só o requestedByUserId cru existia internamente. Associação só pra leitura.
  db.PurchaseRequest.belongsTo(db.User, { foreignKey: 'requested_by_user_id', as: 'requestedByUser', constraints: false });
  db.PurchaseRequestItem.belongsTo(db.PurchaseRequest, { foreignKey: 'purchase_request_id', as: 'purchaseRequest', constraints: false });
  db.Quotation.belongsTo(db.PurchaseRequest, { foreignKey: 'purchase_request_id', as: 'purchaseRequest', constraints: false });
  db.Quotation.hasMany(db.SupplierOffer, { foreignKey: 'quotation_id', as: 'offers', constraints: false });
  db.SupplierOffer.belongsTo(db.Quotation, { foreignKey: 'quotation_id', as: 'quotation', constraints: false });
  db.SupplierOffer.hasMany(db.SupplierOfferItem, { foreignKey: 'supplier_offer_id', as: 'items', constraints: false });
  db.SupplierOfferItem.belongsTo(db.SupplierOffer, { foreignKey: 'supplier_offer_id', as: 'supplierOffer', constraints: false });
  db.SupplierOfferItem.belongsTo(db.PurchaseRequestItem, { foreignKey: 'purchase_request_item_id', as: 'purchaseRequestItem', constraints: false });
  db.PurchaseOrder.belongsTo(db.PurchaseRequest, { foreignKey: 'purchase_request_id', as: 'purchaseRequest', constraints: false });
  db.PurchaseOrder.belongsTo(db.SupplierOffer, { foreignKey: 'supplier_offer_id', as: 'supplierOffer', constraints: false });
  db.PurchaseOrder.hasMany(db.PurchaseOrderItem, { foreignKey: 'purchase_order_id', as: 'items', constraints: false });
  db.PurchaseOrderItem.belongsTo(db.PurchaseOrder, { foreignKey: 'purchase_order_id', as: 'purchaseOrder', constraints: false });
  db.GoodsReceipt.belongsTo(db.PurchaseOrder, { foreignKey: 'purchase_order_id', as: 'purchaseOrder', constraints: false });
  db.GoodsReceipt.hasMany(db.GoodsReceiptItem, { foreignKey: 'goods_receipt_id', as: 'items', constraints: false });
  db.GoodsReceiptItem.belongsTo(db.GoodsReceipt, { foreignKey: 'goods_receipt_id', as: 'goodsReceipt', constraints: false });
  db.GoodsReceiptItem.belongsTo(db.PurchaseOrderItem, { foreignKey: 'purchase_order_item_id', as: 'purchaseOrderItem', constraints: false });
  db.ReceiptDiscrepancy.belongsTo(db.GoodsReceiptItem, { foreignKey: 'goods_receipt_item_id', as: 'goodsReceiptItem', constraints: false });
  db.SupplierEvaluation.belongsTo(db.PurchaseOrder, { foreignKey: 'purchase_order_id', as: 'purchaseOrder', constraints: false });
  db.AiRun.belongsTo(db.User, { foreignKey: 'user_id', as: 'user', constraints: false });
  db.AiSource.belongsTo(db.AiRun, { foreignKey: 'ai_run_id', as: 'aiRun', constraints: false });
  db.AiRecommendation.belongsTo(db.AiRun, { foreignKey: 'ai_run_id', as: 'aiRun', constraints: false });
  db.AiRecommendation.belongsTo(db.User, { foreignKey: 'decided_by_user_id', as: 'decidedByUser', constraints: false });
  db.AuditLog.belongsTo(db.User, { foreignKey: 'user_id', as: 'user', constraints: false });

  // --- Billing (M07 Billing Locação/Utilities) ---
  db.BillingSchedule.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.BillingSchedule.hasMany(db.BillingScheduleItem, { foreignKey: 'billing_schedule_id', as: 'items', constraints: false });
  db.BillingScheduleItem.belongsTo(db.BillingSchedule, { foreignKey: 'billing_schedule_id', as: 'billingSchedule', constraints: false });
  db.CollectionCase.belongsTo(db.BillingSchedule, { foreignKey: 'billing_schedule_id', as: 'billingSchedule', constraints: false });
  db.CollectionCase.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.RentAdjustment.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.GuaranteedRentContract.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.RentAdvance.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.RentAdvance.belongsTo(db.FinancialEntry, { foreignKey: 'principal_entry_id', as: 'principalEntry', constraints: false });
  db.RentAdvance.belongsTo(db.FinancialEntry, { foreignKey: 'cost_entry_id', as: 'costEntry', constraints: false });
  db.UtilityObligation.belongsTo(db.Contract, { foreignKey: 'contract_id', as: 'contract', constraints: false });
  db.UtilityObligation.hasMany(db.UtilityAccount, { foreignKey: 'utility_obligation_id', as: 'accounts', constraints: false });
  db.UtilityAccount.belongsTo(db.UtilityObligation, { foreignKey: 'utility_obligation_id', as: 'obligation', constraints: false });
  db.UtilityReimbursement.belongsTo(db.UtilityObligation, { foreignKey: 'utility_obligation_id', as: 'obligation', constraints: false });
  db.UtilityReimbursement.belongsTo(db.FinancialEntry, { foreignKey: 'financial_entry_id', as: 'financialEntry', constraints: false });
  db.OwnershipTransferTask.belongsTo(db.UtilityObligation, { foreignKey: 'utility_obligation_id', as: 'obligation', constraints: false });

module.exports = db;
