/**
 * Babel 配置:让纯 JS 也能用装饰器语法
 * 这是 NestJS 官方 JS 模式的标准配置
 *   plugin-proposal-decorators  → 支持 @Module/@Injectable/@Controller 等装饰器
 *   plugin-proposal-class-properties → 支持 class 属性
 */
module.exports = {
  presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
  plugins: [
    ['@babel/plugin-proposal-decorators', { legacy: true }],
    ['@babel/plugin-proposal-class-properties', { loose: true }],
  ],
};
