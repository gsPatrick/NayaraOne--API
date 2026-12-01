'use strict';

/**
 * Perfil + avatar do usuário: adiciona a coluna anulável `avatar_url` (TEXT) em
 * "core"."users". Guarda a imagem do avatar como data URL (base64); sem avatar = NULL.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      { tableName: 'users', schema: 'core' },
      'avatar_url',
      {
        type: Sequelize.TEXT,
        allowNull: true,
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn({ tableName: 'users', schema: 'core' }, 'avatar_url');
  },
};
