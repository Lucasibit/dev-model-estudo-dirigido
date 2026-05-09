import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, Alert, FlatList } from 'react-native';
import MapView, { Marker, Circle } from 'react-native-maps';
import * as Location from 'expo-location';
import { db } from './firebaseConfig';
import { collection, getDocs, addDoc, query, orderBy, serverTimestamp } from 'firebase/firestore';

const pontosInteressePadrao = [
  { id: 'cantina', nome: 'Cantina', latitude: -21.76263, longitude: -43.35340 },
  { id: 'biblioteca', nome: 'Biblioteca', latitude: -21.76319, longitude: -43.35240 },
  { id: 'teatro', nome: 'Teatro', latitude: -21.76289, longitude: -43.35273 },
  { id: 'anfiteatro', nome: 'Anfiteatro', latitude: -21.76305, longitude: -43.35296 },
  { id: 'campo', nome: 'Campo', latitude: -21.76264, longitude: -43.35410 },
  { id: 'casa', nome: 'Casa', latitude: -21.749200, longitude:-43.361735 },
];
const raioProximidade = 30;

export default function App() {
  const [pontosInteresse, setPontosInteresse] = useState(pontosInteressePadrao);
  const [usuarioCoords, setUsuarioCoords] = useState(null);
  const [proximidade, setProximidade] = useState({});
  const [checkins, setCheckins] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    carregarDados();
  }, []);

  const carregarDados = async () => {
    setLoading(true);
    try {
      await carregarPontosInteresse();
      await carregarCheckins();
      iniciarLocalizacao();
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      Alert.alert('Erro', 'Não foi possível carregar os dados do Firebase.');
      setLoading(false);
    }
  };

  const carregarPontosInteresse = async () => {
    const snapshot = await getDocs(collection(db, 'pontosInteresse'));
    if (snapshot.empty) {
      const novosPontos = [];
      for (const ponto of pontosInteressePadrao) {
        const ref = await addDoc(collection(db, 'pontosInteresse'), ponto);
        novosPontos.push({ id: ref.id, ...ponto });
      }
      setPontosInteresse(novosPontos);
      return;
    }

    const lista = [];
    snapshot.forEach((doc) => {
      lista.push({ id: doc.id, ...doc.data() });
    });
    setPontosInteresse(lista);
  };

  const carregarCheckins = async () => {
    const q = query(collection(db, 'checkins'), orderBy('timestamp', 'desc'));
    const snapshot = await getDocs(q);
    const lista = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        pontoNome: data.pontoNome,
        latitude: data.latitude,
        longitude: data.longitude,
        timestamp: data.timestamp?.toDate ? data.timestamp.toDate() : null,
      };
    });
    setCheckins(lista);
  };

  const iniciarLocalizacao = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão negada', 'Permita o acesso à localização para usar o mapa.');
      setLoading(false);
      return;
    }

    const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
    setUsuarioCoords(location.coords);
    atualizarProximidade(location.coords);

    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Highest,
        timeInterval: 5000,
        distanceInterval: 5,
      },
      (locationAtualizada) => {
        setUsuarioCoords(locationAtualizada.coords);
        atualizarProximidade(locationAtualizada.coords);
      }
    );

    setLoading(false);

    return () => {
      if (subscription && subscription.remove) {
        subscription.remove();
      }
    };
  };

  const atualizarProximidade = async (coords) => {
    const proximidadesAtuais = {};
    for (const ponto of pontosInteresse) {
      const distanciaMetros = calcularDistancia(coords.latitude, coords.longitude, ponto.latitude, ponto.longitude);
      const estaPerto = distanciaMetros <= raioProximidade;
      proximidadesAtuais[ponto.id] = estaPerto;

      if (estaPerto && !proximidade[ponto.id]) {
        await salvarCheckin(ponto, coords);
      }
    }
    setProximidade(proximidadesAtuais);
  };

  const salvarCheckin = async (ponto, coords) => {
    try {
      await addDoc(collection(db, 'checkins'), {
        pontoId: ponto.id,
        pontoNome: ponto.nome,
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp: serverTimestamp(),
      });
      await carregarCheckins();
    } catch (error) {
      console.error('Erro ao salvar check-in:', error);
    }
  };

  const calcularDistancia = (lat1, lon1, lat2, lon2) => {
    const toRad = (value) => (value * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const formatarDataHora = (data) => {
    if (!data) return '-';
    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const mensagemProximidade = () => {
    if (!usuarioCoords) {
      return 'Buscando localização...';
    }
    const perto = pontosInteresse.filter((ponto) => proximidade[ponto.id]);
    if (perto.length === 0) {
      return 'Você não está próximo de nenhum ponto de interesse.';
    }
    return `Você está próximo de: ${perto.map((p) => p.nome).join(', ')}`;
  };

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        showsUserLocation
        initialRegion={{
          latitude: -21.76290,
          longitude: -43.35305,
          latitudeDelta: 0.0055,
          longitudeDelta: 0.0055,
        }}
      >
        {pontosInteresse.map((ponto) => (
          <Marker
            key={`marker-${ponto.id}`}
            coordinate={{ latitude: ponto.latitude, longitude: ponto.longitude }}
            title={ponto.nome}
            pinColor={proximidade[ponto.id] ? 'red' : 'blue'}
          />
        ))}

        {pontosInteresse.map((ponto) => (
          <Circle
            key={`circle-${ponto.id}`}
            center={{ latitude: ponto.latitude, longitude: ponto.longitude }}
            radius={raioProximidade}
            strokeColor="rgba(255,0,0,0.2)"
            fillColor="rgba(255,0,0,0.05)"
          />
        ))}
      </MapView>

      <View style={styles.statusBar}>
        <Text style={styles.statusText}>{mensagemProximidade()}</Text>
        {usuarioCoords && (
          <Text style={styles.statusSubtext}>
            Latitude: {usuarioCoords.latitude.toFixed(5)} · Longitude: {usuarioCoords.longitude.toFixed(5)}
          </Text>
        )}
      </View>

      <View style={styles.checkinsBox}>
        <Text style={styles.checkinsTitle}>Check-ins realizados</Text>
        {checkins.length === 0 ? (
          <Text style={styles.checkinsEmpty}>Ainda não há check-ins gravados.</Text>
        ) : (
          <FlatList
            data={checkins}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.checkinItem}>
                <Text style={styles.checkinPoint}>{item.pontoNome}</Text>
                <Text style={styles.checkinTime}>{formatarDataHora(item.timestamp)}</Text>
              </View>
            )}
          />
        )}
      </View>

      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#000" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  statusBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 16,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
  },
  statusText: {
    color: '#333',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  statusSubtext: {
    color: '#666',
    fontSize: 13,
  },
  checkinsBox: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    maxHeight: '40%',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  checkinsTitle: {
    color: '#333',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  checkinsEmpty: {
    color: '#666',
    fontSize: 14,
  },
  checkinItem: {
    paddingVertical: 8,
    borderBottomColor: '#ddd',
    borderBottomWidth: 1,
  },
  checkinPoint: {
    color: '#111',
    fontSize: 15,
    fontWeight: '600',
  },
  checkinTime: {
    color: '#555',
    fontSize: 13,
  },
  loading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
});
