# MediaPipe（鏡頭體感用）

- `vision_bundle.mjs`、`vision_wasm_internal.*`：npm `@mediapipe/tasks-vision` 0.10.21
- `pose_landmarker_lite.task`：Pose Landmarker (lite, float16, v1)，來自 Google 的 mediapipe-models

授權：Apache License 2.0，見 `LICENSE`。

直接放在專案裡，玩的時候不連第三方。**不要直接升級到新版**：至少 1.5.0 會把使用統計傳給 Google（`odml.pa.googleapis.com`），
升級前請先確認有沒有這段程式，並重新檢查遊戲裡的隱私說明。
