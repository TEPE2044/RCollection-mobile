// 全局 JS 错误可视化：吞掉异常并弹出错误详情（release 闪退排障用，定位后移除）
import { Alert } from 'react-native';

const errorUtils = globalThis.ErrorUtils;
if (errorUtils) {
  errorUtils.setGlobalHandler((error) => {
    const text =
      error instanceof Error
        ? `${error.name}: ${error.message}\n${(error.stack ?? '').slice(0, 500)}`
        : String(error);
    Alert.alert('已捕获错误', text.slice(0, 800), [{ text: '知道了' }]);
    // 故意不继续抛出：避免进程崩溃导致提示框一闪而过
  });
}
