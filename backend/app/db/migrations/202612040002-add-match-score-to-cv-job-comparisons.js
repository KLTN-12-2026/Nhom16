module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('cv_job_comparisons', 'match_score', {
      type: Sequelize.TINYINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
    })
    await queryInterface.addColumn('cv_job_comparisons', 'scored_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    })
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('cv_job_comparisons', 'scored_at')
    await queryInterface.removeColumn('cv_job_comparisons', 'match_score')
  },
}
