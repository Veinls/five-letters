export default {
  extends: ['stylelint-config-recommended'],
  rules: {
    'rule-empty-line-before': ['always', { except: ['first-nested'] }],
    'at-rule-empty-line-before': ['always', { except: ['first-nested'] }],
  },
};
