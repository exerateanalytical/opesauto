-- V6__complete_syscohada_coa_and_statements.sql
-- Completes SYSCOHADA Révisé (AUDCIF) Chart of Accounts across all 8 statutory classes (Classes 1-8)
-- Includes Capital, Loans, Fixed Assets & Depreciation (28xx), Inventory (32xx), AR/AP/TVA/CNPS/IRPP (4xxx),
-- Banks/Cash (5xxx), Operating Expenses/Depreciation (6xxx), Transport Revenue (7xxx), and HAO/IS (8xxx).

INSERT INTO accounting.gl_account (id, code, name, account_type, control_account, status)
VALUES
  -- Class 1: Ressources Durables
  ('30000000-0000-0000-0000-000000000101', '101300', 'Capital Souscrit, Appelé, Versé Non Amorti', 'EQUITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000111', '111000', 'Réserve Légale OHADA', 'EQUITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000121', '121000', 'Report à Nouveau Créditeur', 'EQUITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000131', '131000', 'Résultat Net de l''Exercice (Bénéfice)', 'EQUITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000162', '162100', 'Emprunts & Dettes Bancaires Acquisition Flotte', 'LIABILITY', false, 'ACTIVE'),

  -- Class 2: Actif Immobilisé & Amortissements (28xx)
  ('30000000-0000-0000-0000-000000000213', '213100', 'Logiciels ERP & Licences de Gestion', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000231', '231300', 'Bâtiments, Gares Routières & Ateliers', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000245', '245100', 'Matériel de Transport — Autocars Interurbains VIP', 'ASSET', true, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000002813', '281300', 'Amortissements des Logiciels & Licences', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000002831', '283100', 'Amortissements des Bâtiments & Gares', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000002845', '284500', 'Amortissements du Matériel de Transport (Autocars)', 'ASSET', false, 'ACTIVE'),

  -- Class 3: Stocks
  ('30000000-0000-0000-0000-000000000321', '321100', 'Stocks Pièces Détachées & Pneumatiques Atelier', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000322', '322100', 'Stocks Carburant & Lubrifiants en Cuve', 'ASSET', false, 'ACTIVE'),

  -- Class 4: Tiers, Fournisseurs, Fiscalité Cameroun (DGI & CNPS)
  ('30000000-0000-0000-0000-000000000401', '401100', 'Fournisseurs Carburant, Pièces & Prestataires', 'LIABILITY', true, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000422', '422000', 'Personnel — Rémunérations Dues', 'LIABILITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000431', '431000', 'CNPS — Cotisations Sociales Cameroun à Payer', 'LIABILITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000441', '441000', 'État — Impôt sur les Sociétés (IS & Acomptes 2.2%)', 'LIABILITY', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000445', '445200', 'TVA Récupérable sur Achats & Services', 'ASSET', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000447', '447200', 'État — IRPP & Centimes Additionnels Retenus', 'LIABILITY', false, 'ACTIVE'),

  -- Class 5: Trésorerie additionnelle
  ('30000000-0000-0000-0000-000000000522', '521200', 'Société Générale Cameroun — Paie & Ops', 'ASSET', true, 'ACTIVE'),

  -- Class 6: Charges d'Exploitation & Amortissements
  ('30000000-0000-0000-0000-000000000604', '604700', 'Fournitures de Bureau & Billets Thermiques', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000625', '625100', 'Primes d''Assurance Flotte & Responsabilité Civile', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000638', '638400', 'Missions, Per Diem Équipages & Péages Routiers', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000641', '641200', 'Patentes, Licences MINTRANS & Taxes Terminales', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000664', '664100', 'Charges Sociales Patronales CNPS', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000671', '671200', 'Intérêts des Emprunts Bancaires Flotte', 'EXPENSE', false, 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000681', '681300', 'Dotations aux Amortissements Immobilisations', 'EXPENSE', false, 'ACTIVE'),

  -- Class 7: Produits complémentaires
  ('30000000-0000-0000-0000-000000000708', '707800', 'Location Autocars Charters & Conventions Corporate', 'REVENUE', false, 'ACTIVE'),

  -- Class 8: HAO & Impôt sur le Résultat
  ('30000000-0000-0000-0000-000000000891', '891000', 'Impôts sur les Bénéfices de l''Exercice (IS Cameroun)', 'EXPENSE', false, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;
