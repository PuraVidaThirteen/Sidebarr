# Android emulator setup (macOS)

You need the Android SDK, an emulator image and Expo Go. These steps use Homebrew.

## Install

```bash
brew install openjdk@17 android-commandlinetools
```

Copy the cmdline-tools into `$ANDROID_HOME/cmdline-tools/latest`, so that
`avdmanager` and `sdkmanager` resolve the SDK root correctly.

Then create an AVD. The one used for development is a Pixel 7 on API 35 (arm64).
Name it whatever you like; `Sidebarr_Pixel` is used below.

## Environment

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"
export ANDROID_SDK_ROOT="$HOME/Library/Android/sdk"
export JAVA_HOME="/opt/homebrew/opt/openjdk@17"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
```

Add those four lines to your `~/.zshrc` to make them permanent.

## Run

```bash
emulator -avd Sidebarr_Pixel &    # boot the emulator
npx expo start --android          # installs Expo Go and opens the app
```
