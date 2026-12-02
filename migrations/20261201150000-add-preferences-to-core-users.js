'use strict';

/**
 * Preferências pessoais do usuário: adiciona a coluna `preferences` (JSONB, default '{}') em
 * "core"."users". Guarda preferências de interface que seguem o usuário entre dispositivos —
 * hoje apenas o tema do painel ({ "theme": "default" | "escuro" | "onyx" }). Definida no
 * onboarding (POST /users/:id/onboarding) e atualizável depois em PATCH /users/:id/preferences.
 * Usuários existentes ficam com objeto vazio.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      { tableName: 'users', schema: 'core' },
      'preferences',
      {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: {},
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn({ tableName: 'users', schema: 'core' }, 'preferences');
  },
};
