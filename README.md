# Vaultly - EVM Testnet Wallet

Vaultly is a minimalist, self-custody EVM testnet wallet built with **Expo, React Native, and JavaScript**. It helps developers and testers manage accounts, switch test networks, scan/display QR codes, and inspect transactions with a clean interface and local key storage.

## ✨ Features

- **Self-Custody Account Engine**: Local mnemonic and HD account derivation powered by `@scure/bip39`, `@scure/bip32`, and `@noble/*` cryptographic libraries.
- **Multi-Testnet Support**: Switch between test networks (such as Anvil, Sepolia, and Base Sepolia) and fetch balances and history via `viem`.
- **QR Send & Receive**: Built-in QR code generation (`react-native-qrcode-svg`) and camera scanning (`expo-camera`) for quick testnet address entry.
- **Security-First Storage**: Sensitive credentials stored in `expo-secure-store`, paired with `expo-screen-capture` protection and `expo-clipboard` helpers.
- **Transaction Flow & Modals**: Onboarding, account switching, network info, history, detail views, and send/receipt modals tailored for testnet workflows.
- **Monospaced Typography**: Uses **Plus Jakarta Sans** and **JetBrains Mono** for clear UI hierarchy and readable hex addresses/hashes.

## 🛠️ Tech Stack

- **Language & Framework**: JavaScript, Expo & React Native
- **EVM & Crypto**: `viem`, `@scure/bip39`, `@scure/bip32`, `@noble/curves`, `@noble/hashes`, `@noble/ciphers`
- **Storage & Security**: `expo-secure-store`, `expo-crypto`, `expo-screen-capture`, `expo-clipboard`, `@react-native-async-storage/async-storage`
- **UI & Media**: `react-native-svg`, `react-native-qrcode-svg`, `react-native-safe-area-context`, `lucide-react-native`, `expo-status-bar`, `expo-font`, `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/jetbrains-mono`, `expo-camera`, `expo-splash-screen`

## 🚀 Getting Started

### Installation via GitHub Release

1. Go to the [Releases](https://github.com/qrssddoo/vaultly-wallet/releases/tag/v0.1.0) page.
2. Download the latest `.apk` asset.
3. Open the APK on your Android device (ensure "Install from Unknown Sources" is enabled).
4. Launch **Vaultly** and set up your testnet wallet!

### Building from Source

1. Clone the repository:
   ```bash
   git clone [https://github.com/qrssddoo/vaultly-wallet.git](https://github.com/qrssddoo/vaultly-wallet.git)
   ```

2. Install dependencies:
   ```bash
   npx expo install viem expo-secure-store expo-crypto expo-screen-capture expo-clipboard react-native-svg react-native-qrcode-svg react-native-safe-area-context lucide-react-native expo-status-bar expo-font @expo-google-fonts/plus-jakarta-sans @expo-google-fonts/jetbrains-mono expo-camera @react-native-async-storage/async-storage expo-splash-screen
   npm install @scure/bip39@2 @scure/bip32@2 @noble/curves@2 @noble/hashes@2 @noble/ciphers@2
   ```

3. Configure environment variables by copying `.env.example` to `.env` and setting your `EXPO_PUBLIC_` RPC endpoints (keep `.env` out of Git).

4. Start the development server:
   ```bash
   npx expo start -c
   ```

## 📂 Project Structure

- `assets/`: App icons, splash assets, and static resources.
- `src/`:
  - `rpc/`: Network definitions, RPC clients, testnet presets, and history fetchers.
  - `screens/`: Onboarding, Home, Accounts, Receive, Scanner, History, Detail, Settings, Tools, and Modals.
  - `storage/`: Local persistence and cache helpers.
  - `tx/`: Transaction formatting, validation, signing/send logic, and wallet hooks.
  - `theme.js`, `ui.js`, `motion.js`, `i18n.js`, `polyfills.js`: Styling, localization, and runtime setup.

## ⚠️ Notes

- Built strictly for **testnet** workflows; do not use mainnet funds on unreviewed builds.
- Never commit `.env`, keystores, APKs, or AABs to version control.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

*Built with ❤️ using JavaScript, Expo, and React Native.*
