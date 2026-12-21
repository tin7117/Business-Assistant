import type { AppResource } from './en-US.js';
import enUS from './en-US.js';

// Vietnamese application wording. Plugin namespaces without a Vietnamese resource fall back to en-US.
const viVN: AppResource = {
  ...enUS,
  'inboxButton.title': 'Hộp thư đến',
  'auth.welcome': 'Chào mừng trở lại',
  'auth.loginDescription': 'Đăng nhập bằng tên người dùng hoặc email và mật khẩu.',
  'auth.signIn': 'Đăng nhập',
  'auth.signingIn': 'Đang đăng nhập…',
  'auth.identifier': 'Tên người dùng hoặc email',
  'auth.password': 'Mật khẩu',
  'auth.forgotLink': 'Quên mật khẩu?',
  'auth.noAccount': 'Chưa có tài khoản?',
  'auth.signUp': 'Đăng ký',
  'auth.username': 'Tên người dùng',
  'auth.email': 'Email',
  'auth.confirmPassword': 'Xác nhận mật khẩu',
  'auth.rememberPassword': 'Nhớ mật khẩu?',
};

export default viVN;
