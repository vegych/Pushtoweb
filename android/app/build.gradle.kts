plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing is configured only through environment variables or Gradle
// properties. Never commit a keystore or a password to the repository.
val releaseKeystorePath = System.getenv("PUSHTOWEB_KEYSTORE")
    ?: (project.findProperty("pushtowebKeystore") as? String)
val releaseStorePassword = System.getenv("PUSHTOWEB_KEYSTORE_PASSWORD")
    ?: (project.findProperty("pushtowebKeystorePassword") as? String)
val releaseKeyAlias = System.getenv("PUSHTOWEB_KEY_ALIAS")
    ?: (project.findProperty("pushtowebKeyAlias") as? String)
    ?: "pushtoweb"
val releaseKeyPassword = System.getenv("PUSHTOWEB_KEY_PASSWORD")
    ?: (project.findProperty("pushtowebKeyPassword") as? String)
    ?: releaseStorePassword

android {
    namespace = "ru.pushtoweb.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "ru.pushtoweb.app"
        minSdk = 26
        targetSdk = 34

        val parsedVersionName = (project.findProperty("versionName") as? String) ?: "1.5.3"
        val calculatedCode = try {
            val parts = parsedVersionName.replace("^v".toRegex(), "").split(".")
            val major = parts.getOrNull(0)?.toIntOrNull() ?: 1
            val minor = parts.getOrNull(1)?.toIntOrNull() ?: 0
            val patch = parts.getOrNull(2)?.toIntOrNull() ?: 0
            // The +100 offset keeps versionCode above earlier debug/CI installs
            // (e.g. 1.4.6 test builds used 10406) while staying monotonic.
            major * 10000 + minor * 100 + patch + 100
        } catch (e: Exception) {
            10100
        }

        versionCode = (project.findProperty("versionCode") as? String)?.toIntOrNull() ?: calculatedCode
        versionName = parsedVersionName
        buildConfigField("String", "APP_VERSION_NAME", "\"${parsedVersionName}\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        if (!releaseKeystorePath.isNullOrBlank() && file(releaseKeystorePath).exists() &&
            !releaseStorePassword.isNullOrBlank()
        ) {
            create("release") {
                storeFile = file(releaseKeystorePath)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        debug {
            isDebuggable = true
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.webkit:webkit:1.12.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
}







