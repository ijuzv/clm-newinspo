/* eslint-disable */
const { readFileSync } = require('fs');

// Reading the SWC compilation config for the spec files
const swcJestConfig = JSON.parse(
  readFileSync(`${__dirname}/.spec.swcrc`, 'utf-8'),
);

// Disable .swcrc look-up by SWC core because we're passing in swcJestConfig ourselves
swcJestConfig.swcrc = false;

module.exports = {
  displayName: 'client-api',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tjm]s$': ['@swc/jest', swcJestConfig],
  },
  transformIgnorePatterns: [
    'node_modules[\\\\/](?!(.*[\\\\/])?(better-auth|@noble|jose)[\\\\/])',
  ],
  moduleFileExtensions: ['ts', 'js', 'html', 'mjs'],
  coverageDirectory: 'test-output/jest/coverage',
};
