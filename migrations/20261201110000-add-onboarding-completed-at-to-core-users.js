'use strict';

/**
 * Onboarding de primeiro acesso: adiciona a coluna anulável `onboarding_completed_at`
 * (TIMESTAMPTZ) em "core"."users". NULL = onboarding pendente (usuário criado por um
 * administrador que ainda não fez o primeiro acesso para definir a própria senha e o perfil);
 * preenchida com o instante em que o próprio usuário conclui o onboarding (POST
 * /users/:id/onboarding). Usuários existentes ficam NULL por padrão.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      { tableName: 'users', schema: 'core' },
      'onboarding_completed_at',
      {
        type: Sequelize.DATE, // TIMESTAMPTZ
        allowNull: true,
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn({ tableName: 'users', schema: 'core' }, 'onboarding_completed_at');
  },
};
