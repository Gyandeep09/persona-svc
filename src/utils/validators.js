const isValidUsername = (username) => /^[a-zA-Z0-9_]{3,30}$/.test(username);

const isValidMobileNumber = (mobile) => /^\+?[0-9]{7,15}$/.test(mobile);

const isValidDateOfBirth = (dob) => {
    const date = new Date(dob);
    if (Number.isNaN(date.getTime())) return false;
    if (date > new Date()) return false; 
    const minDate = new Date();
    minDate.setFullYear(minDate.getFullYear() - 120); 
    if (date < minDate) return false;
    return true;
};

module.exports = { isValidUsername, isValidMobileNumber, isValidDateOfBirth };