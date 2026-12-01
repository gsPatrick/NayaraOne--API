'use strict';

/**
 * Foto do contato (pessoa): adiciona a coluna anulável `photo_url` (TEXT) em
 * "people"."persons". Guarda a imagem como data URL (base64), espelhando o avatar do usuário
 * (migration 20261201090000); sem foto = NULL.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      { tableName: 'persons', schema: 'people' },
      'photo_url',
      {
        type: Sequelize.TEXT,
        allowNull: true,
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn({ tableName: 'persons', schema: 'people' }, 'photo_url');
  },
};
