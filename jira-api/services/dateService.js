const moment = require('moment');

class DateService {
  /**
   * Calculate working days (Monday to Friday) between two dates (inclusive)
   * @param {string|Date} startDate - Start date
   * @param {string|Date} endDate - End date
   * @returns {number} Number of working days
   */
  getWorkingDaysBetween(startDate, endDate) {
    const start = moment(startDate);
    const end = moment(endDate);
    
    if (start.isAfter(end)) {
      return 0;
    }
    
    let workingDays = 0;
    const current = start.clone();
    
    while (current.isSameOrBefore(end, 'day')) {
      // Monday = 1, Tuesday = 2, ..., Friday = 5, Saturday = 6, Sunday = 0
      const dayOfWeek = current.day();
      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        workingDays++;
      }
      current.add(1, 'day');
    }
    
    return workingDays;
  }
  
  /**
   * Calculate working days in the current month
   * @param {string|Date} taskStartDate - Task start date (optional, defaults to month start)
   * @param {string|Date} taskEndDate - Task end date (optional, defaults to month end)
   * @returns {number} Number of working days in current month
   */
  getWorkingDaysInCurrentMonth(taskStartDate = null, taskEndDate = null) {
    const monthStart = moment().startOf('month');
    const monthEnd = moment().endOf('month');
    
    // If task spans multiple months, calculate only the portion in current month
    const effectiveStart = taskStartDate ? moment.max(moment(taskStartDate), monthStart) : monthStart;
    const effectiveEnd = taskEndDate ? moment.min(moment(taskEndDate), monthEnd) : monthEnd;
    
    return this.getWorkingDaysBetween(effectiveStart, effectiveEnd);
  }
  
  /**
   * Calculate monthly hours for a task that spans multiple months
   * @param {number} storyPoints - Story points from Jira (customfield_10016)
   * @param {string|Date} taskStartDate - Task start date (created date)
   * @param {string|Date} taskEndDate - Task end date (due date or current date if no due date)
   * @returns {object} Calculation details
   */
  calculateMonthlyHours(storyPoints, taskStartDate, taskEndDate = null) {
    if (!storyPoints || storyPoints <= 0) {
      return {
        monthlyHours: 0,
        totalHours: 0,
        totalWorkingDays: 0,
        currentMonthWorkingDays: 0,
        calculation: 'No story points assigned'
      };
    }
    
    // Use current date as end date if no due date specified
    const endDate = taskEndDate || moment().format('YYYY-MM-DD');
    const startDate = taskStartDate;
    
    // Calculate total hours based on story points (SP × 2 = Hours)
    const totalHours = storyPoints * 2;
    
    // Calculate total working days for the entire task duration
    const totalWorkingDays = this.getWorkingDaysBetween(startDate, endDate);
    
    // Calculate working days in current month for this task
    const currentMonthWorkingDays = this.getWorkingDaysInCurrentMonth(startDate, endDate);
    
    // Apply the formula: (Total Hours / Total Working Days) × Current Month Working Days
    const monthlyHours = totalWorkingDays > 0 
      ? (totalHours / totalWorkingDays) * currentMonthWorkingDays 
      : 0;
    
    return {
      monthlyHours: Math.round(monthlyHours * 100) / 100,
      totalHours,
      totalWorkingDays,
      currentMonthWorkingDays,
      storyPoints,
      taskPeriod: `${moment(startDate).format('YYYY-MM-DD')} to ${moment(endDate).format('YYYY-MM-DD')}`,
      currentMonth: moment().format('YYYY-MM'),
      calculation: `(${storyPoints} SP × 2) / ${totalWorkingDays} working days × ${currentMonthWorkingDays} days in current month = ${Math.round(monthlyHours * 100) / 100} hours`
    };
  }
  
  /**
   * Check if a task spans multiple months
   * @param {string|Date} startDate - Task start date
   * @param {string|Date} endDate - Task end date
   * @returns {boolean} True if task spans multiple months
   */
  spansMultipleMonths(startDate, endDate = null) {
    if (!endDate) {
      endDate = moment().format('YYYY-MM-DD');
    }
    
    const start = moment(startDate).startOf('month');
    const end = moment(endDate).startOf('month');
    
    return !start.isSame(end, 'month');
  }
  
  /**
   * Get the current month period for filtering
   * @returns {object} Start and end date of current month
   */
  getCurrentMonthPeriod() {
    return {
      startDate: moment().startOf('month').format('YYYY-MM-DD'),
      endDate: moment().endOf('month').format('YYYY-MM-DD'),
      monthName: moment().format('MMMM YYYY')
    };
  }
}

module.exports = new DateService();
