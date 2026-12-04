module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('cv_job_comparisons', 'comparison_version', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    })
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('cv_job_comparisons', 'comparison_version')
  },
}
