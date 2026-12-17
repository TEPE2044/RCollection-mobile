// 自定义入口：在 expo-router 及所有页面模块加载之前安装崩溃捕获（release 排障用，定位后移除）
import './crash-reporter';
import 'expo-router/entry';
