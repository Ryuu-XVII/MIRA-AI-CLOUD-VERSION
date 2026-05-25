import 'dart:convert';
import 'dart:ffi';
import 'dart:typed_data';
import 'package:universal_io/io.dart';
import 'package:ffi/ffi.dart';

// 1. Define the Windows DATA_BLOB struct
sealed class DATA_BLOB extends Struct {
  @Uint32()
  external int cbData;
  external Pointer<Uint8> pbData;
}

// 2. Define C native signatures and Dart signatures
typedef CryptProtectDataNative = Int32 Function(
  Pointer<DATA_BLOB> pDataIn,
  Pointer<Utf16> szDataDescr,
  Pointer<DATA_BLOB> pOptionalEntropy,
  Pointer<Void> pvReserved,
  Pointer<Void> pPromptStruct,
  Uint32 dwFlags,
  Pointer<DATA_BLOB> pDataOut,
);

typedef CryptProtectDataDart = int Function(
  Pointer<DATA_BLOB> pDataIn,
  Pointer<Utf16> szDataDescr,
  Pointer<DATA_BLOB> pOptionalEntropy,
  Pointer<Void> pvReserved,
  Pointer<Void> pPromptStruct,
  int dwFlags,
  Pointer<DATA_BLOB> pDataOut,
);

typedef CryptUnprotectDataNative = Int32 Function(
  Pointer<DATA_BLOB> pDataIn,
  Pointer<Pointer<Utf16>> ppszDataDescr,
  Pointer<DATA_BLOB> pOptionalEntropy,
  Pointer<Void> pvReserved,
  Pointer<Void> pPromptStruct,
  Uint32 dwFlags,
  Pointer<DATA_BLOB> pDataOut,
);

typedef CryptUnprotectDataDart = int Function(
  Pointer<DATA_BLOB> pDataIn,
  Pointer<Pointer<Utf16>> ppszDataDescr,
  Pointer<DATA_BLOB> pOptionalEntropy,
  Pointer<Void> pvReserved,
  Pointer<Void> pPromptStruct,
  int dwFlags,
  Pointer<DATA_BLOB> pDataOut,
);

typedef LocalFreeNative = Pointer<Void> Function(Pointer<Void> hMem);
typedef LocalFreeDart = Pointer<Void> Function(Pointer<Void> hMem);

class Dpapi {
  static late final CryptProtectDataDart _cryptProtect;
  static late final CryptUnprotectDataDart _cryptUnprotect;
  static late final LocalFreeDart _localFree;
  static bool _initialized = false;

  static void init() {
    if (_initialized) return;
    try {
      final crypt32 = DynamicLibrary.open('crypt32.dll');
      _cryptProtect = crypt32
          .lookup<NativeFunction<CryptProtectDataNative>>('CryptProtectData')
          .asFunction<CryptProtectDataDart>();
      _cryptUnprotect = crypt32
          .lookup<NativeFunction<CryptUnprotectDataNative>>('CryptUnprotectData')
          .asFunction<CryptUnprotectDataDart>();

      final kernel32 = DynamicLibrary.open('kernel32.dll');
      _localFree = kernel32
          .lookup<NativeFunction<LocalFreeNative>>('LocalFree')
          .asFunction<LocalFreeDart>();
      _initialized = true;
    } catch (e) {
      print('[DPAPI] Initialization failed: $e');
    }
  }

  static Uint8List? encrypt(String plainText) {
    init();
    if (!_initialized) return null;

    return using((arena) {
      final utf8Bytes = utf8.encode(plainText);
      final pDataInBytes = arena<Uint8>(utf8Bytes.length);
      for (var i = 0; i < utf8Bytes.length; i++) {
        pDataInBytes[i] = utf8Bytes[i];
      }

      final pDataIn = arena<DATA_BLOB>()
        ..ref.cbData = utf8Bytes.length
        ..ref.pbData = pDataInBytes;

      final pDataOut = arena<DATA_BLOB>();

      final success = _cryptProtect(
        pDataIn,
        nullptr,
        nullptr,
        nullptr,
        nullptr,
        0,
        pDataOut,
      );

      if (success == 0) {
        print('[DPAPI] Encryption failed');
        return null;
      }

      final outBlob = pDataOut.ref;
      final resultBytes = Uint8List(outBlob.cbData);
      for (var i = 0; i < outBlob.cbData; i++) {
        resultBytes[i] = outBlob.pbData[i];
      }

      _localFree(outBlob.pbData.cast<Void>());
      return resultBytes;
    });
  }

  static String? decrypt(Uint8List encryptedData) {
    init();
    if (!_initialized) return null;

    return using((arena) {
      final pDataInBytes = arena<Uint8>(encryptedData.length);
      for (var i = 0; i < encryptedData.length; i++) {
        pDataInBytes[i] = encryptedData[i];
      }

      final pDataIn = arena<DATA_BLOB>()
        ..ref.cbData = encryptedData.length
        ..ref.pbData = pDataInBytes;

      final pDataOut = arena<DATA_BLOB>();

      final success = _cryptUnprotect(
        pDataIn,
        nullptr,
        nullptr,
        nullptr,
        nullptr,
        0,
        pDataOut,
      );

      if (success == 0) {
        print('[DPAPI] Decryption failed');
        return null;
      }

      final outBlob = pDataOut.ref;
      final resultBytes = List<int>.generate(outBlob.cbData, (i) => outBlob.pbData[i]);
      final decryptedText = utf8.decode(resultBytes);

      _localFree(outBlob.pbData.cast<Void>());
      return decryptedText;
    });
  }
}

class SecureStorageService {
  File get _credentialsFile {
    if (Platform.isWindows) {
      final appData = Platform.environment['APPDATA'] ?? '';
      final dir = Directory('$appData\\MIRA_AI');
      if (!dir.existsSync()) {
        dir.createSync(recursive: true);
      }
      return File('${dir.path}\\.credentials');
    } else {
      // Android secure private sandbox directory
      final dir = Directory('/data/data/com.example.mira_ai/files');
      if (!dir.existsSync()) {
        dir.createSync(recursive: true);
      }
      return File('${dir.path}/.credentials');
    }
  }

  Future<Map<String, String>> _readAll() async {
    final file = _credentialsFile;
    if (!await file.exists()) return {};

    try {
      if (Platform.isWindows) {
        final encryptedBytes = await file.readAsBytes();
        final decryptedText = Dpapi.decrypt(encryptedBytes);
        if (decryptedText == null || decryptedText.isEmpty) return {};

        final Map<String, dynamic> rawMap = jsonDecode(decryptedText);
        return rawMap.map((k, v) => MapEntry(k, v.toString()));
      } else {
        // On Android, read JSON string directly from sandboxed private file
        final text = await file.readAsString();
        if (text.isEmpty) return {};
        
        final Map<String, dynamic> rawMap = jsonDecode(text);
        return rawMap.map((k, v) => MapEntry(k, v.toString()));
      }
    } catch (e) {
      print('[SECURE_STORAGE] Error reading credentials: $e');
      return {};
    }
  }

  Future<void> _writeAll(Map<String, String> data) async {
    try {
      final jsonText = jsonEncode(data);
      final file = _credentialsFile;

      if (Platform.isWindows) {
        final encryptedBytes = Dpapi.encrypt(jsonText);
        if (encryptedBytes == null) {
          throw Exception('Failed to encrypt credential storage data');
        }
        await file.writeAsBytes(encryptedBytes, flush: true);
      } else {
        // On Android, write JSON string directly to sandboxed private file
        await file.writeAsString(jsonText, flush: true);
      }
    } catch (e) {
      print('[SECURE_STORAGE] Error writing credentials: $e');
    }
  }

  /// Write a key-value pair securely.
  Future<void> write({required String key, required String value}) async {
    final data = await _readAll();
    data[key] = value;
    await _writeAll(data);
  }

  /// Read a key securely.
  Future<String?> read({required String key}) async {
    final data = await _readAll();
    return data[key];
  }

  /// Delete a key securely.
  Future<void> delete({required String key}) async {
    final data = await _readAll();
    if (data.containsKey(key)) {
      data.remove(key);
      await _writeAll(data);
    }
  }

  /// Delete all stored credentials.
  Future<void> deleteAll() async {
    final file = _credentialsFile;
    if (await file.exists()) {
      await file.delete();
    }
  }
}
